import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_INPUT_CHARS, MAX_SENT_MESSAGES, SLOW_AFTER_MS, toHistory, useChatStore } from "@/store/chatStore";
import { CARD, fullAnswer, jsonResponse, mockFetch, sse, sseResponse } from "../helpers/chat-mock";

const initial = useChatStore.getState();
beforeEach(() => {
  sessionStorage.clear();
  useChatStore.setState({ ...initial, messages: [], status: "idle", toolLabel: "", open: false });
});
afterEach(() => vi.unstubAllGlobals());

const state = () => useChatStore.getState();
const sentBody = (fetchMock, i = 0) => JSON.parse(fetchMock.mock.calls[i][1].body);

describe("toHistory", () => {
  it("bỏ tin lỗi / rỗng, cắt độ dài, chỉ gửi các tin gần nhất", () => {
    const long = "a".repeat(MAX_INPUT_CHARS + 50);
    const messages = [
      { role: "user", content: " hỏi 1 " },
      { role: "assistant", content: "", error: "lỗi" },
      { role: "assistant", content: "trả lời dở", error: "lỗi" },
      { role: "user", content: long },
      { role: "assistant", content: "ok", products: [CARD] },
    ];
    expect(toHistory(messages)).toEqual([
      { role: "user", content: "hỏi 1" },
      { role: "user", content: "a".repeat(MAX_INPUT_CHARS) },
      { role: "assistant", content: "ok" },
    ]);
    const many = Array.from({ length: 50 }, (_, i) => ({ role: i % 2 ? "assistant" : "user", content: `${i}` }));
    expect(toHistory(many)).toHaveLength(MAX_SENT_MESSAGES);
    expect(toHistory(many).at(-1).content).toBe("49");
  });
});

describe("useChatStore", () => {
  it("send: thêm câu hỏi + câu trả lời ghép dần từ stream, nhãn tool, thẻ sản phẩm", async () => {
    const { fetchMock, queue } = mockFetch();
    let release;
    queue.push((init) => sseResponse(fullAnswer(), { gate: new Promise((r) => (release = r)), signal: init.signal }));

    const pending = state().send("  Da dầu dùng gì?  ");
    expect(state().status).toBe("streaming");
    await vi.waitFor(() => expect(state().messages.at(-1).products).toEqual([CARD]));
    expect(state().messages.at(-1).content).toBe("Bạn thử **Gel rửa mặt bí đao Cocoon** giá 175.000đ nhé.");
    release();
    await pending;

    expect(sentBody(fetchMock)).toEqual({ messages: [{ role: "user", content: "Da dầu dùng gì?" }] });
    expect(state()).toMatchObject({ status: "idle", toolLabel: "" });
    expect(state().messages.map((m) => m.role)).toEqual(["user", "assistant"]);
    expect(state().messages[0].content).toBe("Da dầu dùng gì?");
  });

  it("nhãn tool hiện khi trợ lý đang tra cứu, mất khi chữ tới", async () => {
    const { queue } = mockFetch();
    let release;
    queue.push((init) =>
      sseResponse([sse("tool", { name: "search_products", label: "Đang tìm sản phẩm…" }), sse("text", { text: "Có" }), sse("done", {})], {
        gate: new Promise((r) => (release = r)),
        signal: init.signal,
      })
    );
    const pending = state().send("hỏi");
    await vi.waitFor(() => expect(state().messages.at(-1).content).toBe("Có"));
    expect(state().toolLabel).toBe("");
    release();
    await pending;
  });

  describe("chờ lâu (model đang nạp)", () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    // Phản hồi đứng yên cho tới khi bấm dừng
    const hang = (chunks) => (init) => sseResponse(chunks, { gate: new Promise(() => {}), signal: init.signal });

    it("quá SLOW_AFTER_MS chưa có chữ -> slow (kể cả đã có nhãn tool); dừng thì tắt", async () => {
      const { queue } = mockFetch();
      queue.push(hang([sse("tool", { name: "search_products", label: "Đang tìm…" }), sse("done", {})]));
      const pending = state().send("hỏi");
      await vi.advanceTimersByTimeAsync(SLOW_AFTER_MS - 1);
      expect(state().slow).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      expect(state().slow).toBe(true);
      state().stop();
      await pending;
      expect(state()).toMatchObject({ slow: false, status: "idle" });
    });

    it("chữ đã tới -> không báo chậm dù câu trả lời kéo dài", async () => {
      const { queue } = mockFetch();
      queue.push(hang([sse("text", { text: "Có" }), sse("done", {})]));
      const pending = state().send("hỏi");
      await vi.advanceTimersByTimeAsync(SLOW_AFTER_MS * 2);
      expect(state().messages.at(-1).content).toBe("Có");
      expect(state().slow).toBe(false);
      state().stop();
      await pending;
    });
  });

  it("câu hỏi sau gửi kèm lịch sử", async () => {
    const { fetchMock, queue } = mockFetch();
    queue.push(sseResponse(fullAnswer()), sseResponse([sse("text", { text: "Có" }), sse("done", {})]));
    await state().send("Da dầu dùng gì?");
    await state().send("Còn toner?");
    expect(sentBody(fetchMock, 1).messages).toEqual([
      { role: "user", content: "Da dầu dùng gì?" },
      { role: "assistant", content: "Bạn thử **Gel rửa mặt bí đao Cocoon** giá 175.000đ nhé." },
      { role: "user", content: "Còn toner?" },
    ]);
  });

  it("không gửi câu rỗng, không gửi khi đang trả lời", async () => {
    const { fetchMock, queue } = mockFetch();
    await state().send("   ");
    expect(fetchMock).not.toHaveBeenCalled();
    queue.push((init) => sseResponse([sse("done", {})], { gate: new Promise(() => {}), signal: init.signal }));
    state().send("1");
    await state().send("2");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    state().stop();
  });

  it("lỗi (429) -> ghi lỗi vào tin trả lời, không gửi tin lỗi lần sau; Thử lại hỏi lại câu cuối", async () => {
    const { fetchMock, queue } = mockFetch();
    queue.push(jsonResponse(429, { message: "Bạn hỏi trợ lý hơi nhiều rồi." }));
    await state().send("Serum nào?");
    expect(state().messages.at(-1)).toMatchObject({ role: "assistant", content: "", error: "Bạn hỏi trợ lý hơi nhiều rồi." });
    expect(state().status).toBe("idle");

    queue.push(sseResponse([sse("text", { text: "Có serum" }), sse("done", {})]));
    await state().retry();
    expect(sentBody(fetchMock, 1).messages).toEqual([{ role: "user", content: "Serum nào?" }]);
    expect(state().messages.map((m) => [m.role, m.content, m.error])).toEqual([
      ["user", "Serum nào?", undefined],
      ["assistant", "Có serum", undefined],
    ]);
  });

  it("bấm dừng -> giữ chữ đã có, đánh dấu đã dừng; chưa có chữ thì ghi 'Đã dừng.'", async () => {
    const { queue } = mockFetch();
    queue.push((init) => sseResponse([sse("text", { text: "Bạn thử" }), sse("done", {})], { gate: new Promise(() => {}), signal: init.signal }));
    const pending = state().send("hỏi");
    await vi.waitFor(() => expect(state().messages.at(-1).content).toBe("Bạn thử"));
    state().stop();
    await pending;
    expect(state().messages.at(-1)).toMatchObject({ content: "Bạn thử", stopped: true });
    expect(state().messages.at(-1).error).toBeUndefined();

    queue.push((init) => sseResponse([sse("done", {})], { gate: new Promise(() => {}), signal: init.signal }));
    const second = state().send("hỏi nữa");
    state().stop();
    await second;
    expect(state().messages.at(-1)).toMatchObject({ content: "Đã dừng.", stopped: true });
  });

  it("cuộc trò chuyện mới -> hủy request đang chạy, xóa tin", async () => {
    const { queue } = mockFetch();
    let signal;
    queue.push((init) => {
      signal = init.signal;
      return sseResponse([sse("done", {})], { gate: new Promise(() => {}), signal: init.signal });
    });
    const pending = state().send("hỏi");
    state().reset();
    await pending;
    expect(signal.aborted).toBe(true);
    expect(state()).toMatchObject({ messages: [], status: "idle" });
  });

  it("lưu vào sessionStorage; đọc lại thì tin trả lời đang dở được đánh dấu đã dừng", async () => {
    const { queue } = mockFetch();
    queue.push(sseResponse(fullAnswer()));
    await state().send("Da dầu dùng gì?");
    const saved = JSON.parse(sessionStorage.getItem("chat"));
    expect(saved.state.messages).toHaveLength(2);
    expect(saved.state).not.toHaveProperty("status");

    // Giả tải lại trang lúc đang chờ trả lời
    saved.state.messages.push({ id: "u", role: "user", content: "hỏi" }, { id: "a", role: "assistant", content: "", products: [] });
    useChatStore.setState({ messages: [] }); // (cũng ghi sessionStorage) -> ghi bản giả sau
    sessionStorage.setItem("chat", JSON.stringify(saved));
    await useChatStore.persist.rehydrate();
    expect(state().messages).toHaveLength(4);
    expect(state().messages.at(-1)).toMatchObject({ content: "Đã dừng.", stopped: true });
    expect(state().messages[1].products).toEqual([CARD]);
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";
import { ChatError, createSSEParser, fetchChatStatus, streamChat } from "@/lib/chatStream";
import { CARD, fullAnswer, jsonResponse, mockFetch, sse, sseResponse } from "../helpers/chat-mock";

afterEach(() => vi.unstubAllGlobals());

const HISTORY = [{ role: "user", content: "Da dầu dùng gì?" }];

describe("createSSEParser", () => {
  it("ghép sự kiện bị cắt giữa nhiều mẩu, bỏ dòng giữ kết nối, hiểu \\r\\n", () => {
    const events = [];
    const parser = createSSEParser((e) => events.push(e));
    const raw = `: ping\n\n${sse("tool", { name: "search_products" })}event: text\r\ndata: {"text":"Chào"}\r\n\r\n`;
    for (const ch of raw) parser.push(ch); // từng ký tự một
    parser.end();
    expect(events).toEqual([
      { type: "tool", data: { name: "search_products" } },
      { type: "text", data: { text: "Chào" } },
    ]);
  });

  it("data nhiều dòng, JSON hỏng thì bỏ qua, sự kiện cuối không có dòng trống vẫn đọc khi end()", () => {
    const events = [];
    const parser = createSSEParser((e) => events.push(e));
    parser.push('event: x\ndata: {"a":\ndata: 1}\n\nevent: bad\ndata: {oops\n\nevent: done\ndata: {"rounds":1}');
    expect(events).toEqual([{ type: "x", data: { a: 1 } }]);
    parser.end();
    expect(events.at(-1)).toEqual({ type: "done", data: { rounds: 1 } });
  });
});

describe("streamChat", () => {
  it("gửi POST /api/chat kèm lịch sử, cookie; trả từng sự kiện theo thứ tự", async () => {
    const { fetchMock, queue } = mockFetch();
    queue.push(sseResponse(fullAnswer()));
    const events = [];
    await streamChat({ messages: HISTORY, onEvent: (e) => events.push(e) });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/chat");
    expect(init).toMatchObject({ method: "POST", credentials: "include" });
    expect(JSON.parse(init.body)).toEqual({ messages: HISTORY });
    expect(events).toEqual([
      { type: "tool", name: "search_products", label: "Đang tìm sản phẩm…" },
      { type: "text", text: "Bạn thử **Gel rửa mặt bí đao Cocoon** " },
      { type: "text", text: "giá 175.000đ nhé." },
      { type: "products", products: [CARD] },
      { type: "done", rounds: 2 },
    ]);
  });

  it.each([
    [429, { message: "Bạn hỏi trợ lý hơi nhiều rồi." }, "Bạn hỏi trợ lý hơi nhiều rồi."],
    [503, { message: "Trợ lý AI đang bảo trì" }, "Trợ lý AI đang bảo trì"],
  ])("lỗi trước khi stream (%i) -> ChatError với thông báo của server", async (status, body, message) => {
    const { queue } = mockFetch();
    queue.push(jsonResponse(status, body));
    await expect(streamChat({ messages: HISTORY })).rejects.toMatchObject({ name: "ChatError", status, message });
  });

  it("lỗi không phải JSON (proxy 502) -> câu chung chung", async () => {
    const { queue } = mockFetch();
    queue.push(new Response("<html>Bad gateway</html>", { status: 502 }));
    const err = await streamChat({ messages: HISTORY }).catch((e) => e);
    expect(err).toBeInstanceOf(ChatError);
    expect(err.message).toMatch(/sự cố/);
  });

  it("sự kiện error giữa chừng -> chữ trước đó vẫn tới, rồi ném ChatError", async () => {
    const { queue } = mockFetch();
    queue.push(sseResponse([sse("text", { text: "Bạn " }), sse("error", { message: "Trợ lý trả lời quá lâu", status: 504 }), sse("text", { text: "không tới" })]));
    const events = [];
    const err = await streamChat({ messages: HISTORY, onEvent: (e) => events.push(e) }).catch((e) => e);
    expect(events).toEqual([{ type: "text", text: "Bạn " }]);
    expect(err).toMatchObject({ name: "ChatError", status: 504, message: "Trợ lý trả lời quá lâu" });
  });

  it("stream đóng mà không có done (mất kết nối) -> báo lỗi", async () => {
    const { queue } = mockFetch();
    queue.push(sseResponse([sse("text", { text: "Bạn" })]));
    await expect(streamChat({ messages: HISTORY })).rejects.toThrow(/Mất kết nối/);
  });

  it("lỗi mạng -> ChatError dễ hiểu", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    await expect(streamChat({ messages: HISTORY })).rejects.toThrow(/Không kết nối được trợ lý/);
  });

  it("khách bấm dừng giữa chừng -> ném AbortError, không phải ChatError", async () => {
    const { queue } = mockFetch();
    const controller = new AbortController();
    queue.push((init) => sseResponse([sse("text", { text: "Bạn" }), sse("done", {})], { gate: new Promise(() => {}), signal: init.signal }));
    const events = [];
    const pending = streamChat({ messages: HISTORY, signal: controller.signal, onEvent: (e) => events.push(e) });
    await vi.waitFor(() => expect(events).toHaveLength(1));
    controller.abort(new DOMException("stop", "AbortError"));
    const err = await pending.catch((e) => e);
    expect(err.name).toBe("AbortError");
    expect(err).not.toBeInstanceOf(ChatError);
  });
});

describe("fetchChatStatus", () => {
  it("đọc { enabled, ready }", async () => {
    mockFetch({ status: { enabled: true, ready: false } });
    await expect(fetchChatStatus()).resolves.toEqual({ enabled: true, ready: false });
  });

  it("lỗi mạng / lỗi server -> coi như tắt", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed")));
    await expect(fetchChatStatus()).resolves.toEqual({ enabled: false, ready: false });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse(500, {})));
    await expect(fetchChatStatus()).resolves.toEqual({ enabled: false, ready: false });
  });
});

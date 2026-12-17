import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { resetNav } from "../../helpers/navigation-mock";
import { CARD, fullAnswer, jsonResponse, mockFetch, sse, sseResponse } from "../../helpers/chat-mock";
import { SLOW_TEXT, useChatStore } from "@/store/chatStore";
import ChatWidget, { SUGGESTIONS } from "@/components/chat/ChatWidget";

vi.mock("next/navigation", async () => (await import("../../helpers/navigation-mock")).navigationMock());

const initial = useChatStore.getState();
beforeEach(() => {
  resetNav();
  sessionStorage.clear();
  useChatStore.setState({ ...initial, messages: [], status: "idle", toolLabel: "", open: false });
});
afterEach(() => vi.unstubAllGlobals());

const openButton = () => screen.findByRole("button", { name: "Mở trợ lý tư vấn" });
async function openChat(user) {
  await user.click(await openButton());
  return screen.getByRole("dialog", { name: "Trợ lý mỹ phẩm" });
}

describe("ChatWidget", () => {
  it("server tắt AI -> không hiện nút chat", async () => {
    const { fetchMock } = mockFetch({ status: { enabled: false, ready: false } });
    const { container } = render(<ChatWidget />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/chat/status", expect.anything()));
    expect(container).toBeEmptyDOMElement();
  });

  it("trang quản trị -> không hiện", async () => {
    mockFetch();
    resetNav({ pathname: "/admin/products" });
    const { container } = render(<ChatWidget />);
    await new Promise((r) => setTimeout(r, 20));
    expect(container).toBeEmptyDOMElement();
  });

  it("Ollama chưa sẵn sàng -> báo bảo trì, không cho gửi", async () => {
    const user = userEvent.setup();
    mockFetch({ status: { enabled: true, ready: false } });
    render(<ChatWidget />);
    const dialog = await openChat(user);
    expect(within(dialog).getByRole("alert")).toHaveTextContent(/bảo trì/);
    expect(within(dialog).getByLabelText("Nhập câu hỏi")).toBeDisabled();
    expect(within(dialog).queryByText(SUGGESTIONS[0])).not.toBeInTheDocument();
  });

  it("hỏi bằng Enter: hiện câu hỏi, nhãn đang tìm, câu trả lời (đậm, không link), thẻ sản phẩm", async () => {
    const user = userEvent.setup();
    const { fetchMock, queue } = mockFetch();
    let release;
    queue.push((init) =>
      sseResponse(
        [
          sse("tool", { name: "search_products", label: "Đang tìm sản phẩm…" }),
          sse("text", { text: "Bạn thử **Gel rửa mặt bí đao Cocoon** nhé, xem tại www.cosmetics-shop.com/gel.\n- Giá 175.000đ" }),
          sse("products", { products: [CARD] }),
          sse("done", { rounds: 2 }),
        ],
        { gate: new Promise((r) => (release = r)), signal: init.signal }
      )
    );
    render(<ChatWidget />);
    const dialog = await openChat(user);
    const input = within(dialog).getByLabelText("Nhập câu hỏi");
    expect(input).toHaveFocus();

    await user.type(input, "Da dầu dùng gì?{Enter}");
    expect(input).toHaveValue("");
    expect(within(dialog).getByText("Da dầu dùng gì?")).toBeInTheDocument();
    // Đang trả lời: nút Dừng thay nút Gửi
    expect(await within(dialog).findByRole("button", { name: "Dừng" })).toBeInTheDocument();

    const bold = await within(dialog).findByText("Gel rửa mặt bí đao Cocoon", { selector: "strong" });
    expect(bold).toBeInTheDocument();
    expect(within(dialog).getByText("Giá 175.000đ").tagName).toBe("LI");
    expect(dialog).not.toHaveTextContent("cosmetics-shop");

    release();
    const card = await within(dialog).findByTestId("chat-product");
    expect(card).toHaveAttribute("href", "/products/gel-rua-mat-bi-dao-cocoon");
    expect(card).toHaveTextContent("Cocoon");
    expect(card).toHaveTextContent(/175\.000.*295\.000/);
    // Link duy nhất trong khung chat là thẻ sản phẩm
    expect(within(dialog).getAllByRole("link")).toEqual([card]);
    expect(await within(dialog).findByRole("button", { name: "Gửi" })).toBeInTheDocument();
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).messages).toEqual([{ role: "user", content: "Da dầu dùng gì?" }]);
  });

  it("chờ lâu -> báo trợ lý đang khởi động thay cho nhãn đang tìm", async () => {
    const user = userEvent.setup();
    mockFetch();
    useChatStore.setState({
      status: "streaming",
      toolLabel: "Đang tìm sản phẩm…",
      messages: [
        { id: "1", role: "user", content: "hỏi" },
        { id: "2", role: "assistant", content: "", products: [] },
      ],
    });
    // Giữ state vừa đặt: không đọc lại từ sessionStorage
    vi.spyOn(useChatStore.persist, "rehydrate").mockImplementation(() => {});
    render(<ChatWidget />);
    const dialog = await openChat(user);
    expect(within(dialog).getByRole("status")).toHaveTextContent("Đang tìm sản phẩm…");
    act(() => useChatStore.setState({ slow: true }));
    expect(within(dialog).getByRole("status")).toHaveTextContent(SLOW_TEXT);
    vi.restoreAllMocks();
  });

  it("Shift+Enter xuống dòng, không gửi", async () => {
    const user = userEvent.setup();
    const { fetchMock } = mockFetch();
    render(<ChatWidget />);
    const dialog = await openChat(user);
    const input = within(dialog).getByLabelText("Nhập câu hỏi");
    await user.type(input, "dòng 1{Shift>}{Enter}{/Shift}dòng 2");
    expect(input).toHaveValue("dòng 1\ndòng 2");
    expect(fetchMock).toHaveBeenCalledTimes(1); // chỉ /status
  });

  it("bấm câu gợi ý -> gửi luôn câu đó", async () => {
    const user = userEvent.setup();
    const { fetchMock, queue } = mockFetch();
    queue.push(sseResponse(fullAnswer()));
    render(<ChatWidget />);
    const dialog = await openChat(user);
    await user.click(within(dialog).getByRole("button", { name: SUGGESTIONS[0] }));
    await within(dialog).findByTestId("chat-product");
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).messages[0].content).toBe(SUGGESTIONS[0]);
  });

  it("lỗi -> hiện thông báo + Thử lại", async () => {
    const user = userEvent.setup();
    const { queue } = mockFetch();
    queue.push(jsonResponse(429, { message: "Bạn hỏi trợ lý hơi nhiều rồi." }), sseResponse(fullAnswer()));
    render(<ChatWidget />);
    const dialog = await openChat(user);
    await user.type(within(dialog).getByLabelText("Nhập câu hỏi"), "Serum?{Enter}");
    expect(await within(dialog).findByText("Bạn hỏi trợ lý hơi nhiều rồi.")).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Thử lại" }));
    await within(dialog).findByTestId("chat-product");
    expect(within(dialog).queryByText("Bạn hỏi trợ lý hơi nhiều rồi.")).not.toBeInTheDocument();
    expect(within(dialog).getAllByText("Serum?")).toHaveLength(1);
  });

  it("bấm Dừng -> dừng stream, giữ chữ đã có", async () => {
    const user = userEvent.setup();
    const { queue } = mockFetch();
    queue.push((init) => sseResponse([sse("text", { text: "Bạn thử" }), sse("done", {})], { gate: new Promise(() => {}), signal: init.signal }));
    render(<ChatWidget />);
    const dialog = await openChat(user);
    await user.type(within(dialog).getByLabelText("Nhập câu hỏi"), "hỏi{Enter}");
    await within(dialog).findByText("Bạn thử");
    await user.click(within(dialog).getByRole("button", { name: "Dừng" }));
    expect(await within(dialog).findByRole("button", { name: "Gửi" })).toBeInTheDocument();
    expect(within(dialog).getByText("Bạn thử")).toBeInTheDocument();
  });

  it("cuộc trò chuyện mới xóa tin; Esc / nút × đóng khung; bấm thẻ sản phẩm thì đóng khung", async () => {
    const user = userEvent.setup();
    const { queue } = mockFetch();
    queue.push(sseResponse(fullAnswer()));
    render(<ChatWidget />);
    let dialog = await openChat(user);
    await user.type(within(dialog).getByLabelText("Nhập câu hỏi"), "hỏi{Enter}");
    const card = await within(dialog).findByTestId("chat-product");

    card.addEventListener("click", (e) => e.preventDefault()); // không chuyển trang thật trong jsdom
    await user.click(card);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    dialog = await openChat(user);
    await user.click(within(dialog).getByRole("button", { name: "Cuộc trò chuyện mới" }));
    expect(within(dialog).queryByText("hỏi")).not.toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: SUGGESTIONS[0] })).toBeInTheDocument();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    dialog = await openChat(user);
    await user.click(within(dialog).getAllByRole("button", { name: "Đóng trợ lý" })[0]);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("tải lại trang: đọc lại cuộc trò chuyện từ sessionStorage", async () => {
    sessionStorage.setItem(
      "chat",
      JSON.stringify({
        state: {
          open: true,
          messages: [
            { id: "1", role: "user", content: "Câu hỏi cũ" },
            { id: "2", role: "assistant", content: "Trả lời cũ", products: [CARD] },
          ],
        },
        version: 0,
      })
    );
    mockFetch();
    render(<ChatWidget />);
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Câu hỏi cũ")).toBeInTheDocument();
    expect(within(dialog).getByText("Trả lời cũ")).toBeInTheDocument();
    expect(within(dialog).getByTestId("chat-product")).toBeInTheDocument();
  });
});

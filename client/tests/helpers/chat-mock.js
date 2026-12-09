import { vi } from "vitest";

// Dựng phản hồi SSE giả cho fetch("/api/chat"). chunks: các mẩu chữ server gửi (có thể cắt ngang sự kiện).
// gate: Promise, đọc tới mẩu cuối thì chờ (để test trạng thái "đang trả lời" / bấm dừng).
export function sseResponse(chunks, { gate, signal } = {}) {
  const encoder = new TextEncoder();
  let i = 0;
  const body = new ReadableStream({
    async pull(controller) {
      if (gate && i === chunks.length - 1) {
        try {
          await new Promise((resolve, reject) => {
            if (signal?.aborted) return reject(new DOMException("aborted", "AbortError"));
            gate.then(resolve);
            signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")), { once: true });
          });
        } catch (err) {
          controller.error(err);
          return;
        }
      }
      if (i >= chunks.length) return controller.close();
      controller.enqueue(encoder.encode(chunks[i++]));
    },
  });
  return new Response(body, { status: 200, headers: { "Content-Type": "text/event-stream" } });
}

// 1 sự kiện SSE
export const sse = (type, data) => `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`;

export const jsonResponse = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

export const CARD = {
  slug: "gel-rua-mat-bi-dao-cocoon",
  name: "Gel rửa mặt bí đao Cocoon",
  brand: "Cocoon",
  image: "https://placehold.co/800x800/png?text=Cocoon",
  url: "/products/gel-rua-mat-bi-dao-cocoon",
  priceFrom: 175000,
  priceTo: 295000,
};

// Câu trả lời đầy đủ: gọi tool -> chữ (cắt nhỏ) -> thẻ -> xong
export const fullAnswer = () => [
  sse("tool", { name: "search_products", label: "Đang tìm sản phẩm…" }),
  sse("text", { text: "Bạn thử **Gel rửa mặt bí đao Cocoon** " }).slice(0, 20),
  sse("text", { text: "Bạn thử **Gel rửa mặt bí đao Cocoon** " }).slice(20),
  ": ping\n\n",
  sse("text", { text: "giá 175.000đ nhé." }),
  sse("products", { products: [CARD] }),
  sse("done", { rounds: 2 }),
];

// fetch giả: /api/chat/status trả status, /api/chat lấy lần lượt từ hàng đợi
export function mockFetch({ status = { enabled: true, ready: true } } = {}) {
  const queue = [];
  const fetchMock = vi.fn(async (url, init = {}) => {
    if (url === "/api/chat/status") return jsonResponse(200, status);
    const next = queue.shift();
    if (!next) throw new Error("hết phản hồi giả");
    return typeof next === "function" ? next(init) : next;
  });
  vi.stubGlobal("fetch", fetchMock);
  return { fetchMock, queue };
}

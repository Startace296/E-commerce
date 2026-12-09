// Gọi API trợ lý AI (POST /api/chat) và đọc câu trả lời dạng SSE.
// Không dùng EventSource vì nó chỉ gửi được GET; ở đây cần POST kèm lịch sử chat.
// Server gửi từng sự kiện: "event: <loại>\ndata: <JSON>\n\n"; dòng bắt đầu bằng ":" là
// tín hiệu giữ kết nối, bỏ qua.

export class ChatError extends Error {
  constructor(message, status = 0) {
    super(message);
    this.name = "ChatError";
    this.status = status;
  }
}

const NETWORK_ERROR = "Không kết nối được trợ lý. Bạn kiểm tra mạng rồi thử lại nhé.";
const GENERIC_ERROR = "Trợ lý đang gặp sự cố. Bạn thử lại sau ít phút nhé.";

// Đọc 1 khối sự kiện. Trả null nếu không có dữ liệu (chỉ là dòng giữ kết nối).
function parseBlock(block) {
  let type = "message";
  const data = [];
  for (const line of block.split(/\r?\n/)) {
    if (!line || line.startsWith(":")) continue;
    const colon = line.indexOf(":");
    const field = colon < 0 ? line : line.slice(0, colon);
    const value = colon < 0 ? "" : line.slice(colon + 1).replace(/^ /, "");
    if (field === "event") type = value;
    else if (field === "data") data.push(value);
  }
  if (!data.length) return null;
  try {
    return { type, data: JSON.parse(data.join("\n")) };
  } catch {
    return null;
  }
}

/**
 * Bộ tách sự kiện SSE: nhận từng mẩu chữ (có thể cắt ngang giữa sự kiện), gọi onEvent khi đủ 1 sự kiện.
 * @param {(event: { type: string, data: any }) => void} onEvent
 */
export function createSSEParser(onEvent) {
  let buffer = "";
  const drain = (final) => {
    const blocks = buffer.split(/\r?\n\r?\n/);
    buffer = final ? "" : blocks.pop();
    for (const block of blocks) {
      const event = parseBlock(block);
      if (event) onEvent(event);
    }
  };
  return {
    push(chunk) {
      buffer += chunk;
      drain(false);
    },
    end() {
      drain(true);
    },
  };
}

async function errorFrom(res) {
  try {
    const body = await res.json();
    if (body?.message) return new ChatError(body.message, res.status);
  } catch {
    /* không phải JSON */
  }
  return new ChatError(GENERIC_ERROR, res.status);
}

/**
 * Gửi cuộc trò chuyện, gọi onEvent cho từng sự kiện: text / tool / products / done.
 * Sự kiện "error" của server và lỗi trước khi stream (400, 429, 503...) đều ném ChatError.
 * Khách bấm dừng (signal) -> ném lỗi AbortError.
 */
export async function streamChat({ messages, signal, onEvent = () => {} }) {
  let res;
  try {
    res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
      credentials: "include",
      body: JSON.stringify({ messages }),
      signal,
    });
  } catch (err) {
    if (err?.name === "AbortError") throw err;
    throw new ChatError(NETWORK_ERROR);
  }
  if (!res.ok) throw await errorFrom(res);
  if (!res.body) throw new ChatError(GENERIC_ERROR, res.status);

  let failure = null;
  let done = false;
  const parser = createSSEParser(({ type, data }) => {
    if (failure) return;
    if (type === "error") failure = new ChatError(data?.message || GENERIC_ERROR, data?.status || 500);
    else {
      if (type === "done") done = true;
      onEvent({ type, ...data });
    }
  });

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  try {
    for (;;) {
      const { value, done: finished } = await reader.read();
      if (finished) break;
      parser.push(decoder.decode(value, { stream: true }));
      if (failure) {
        await reader.cancel().catch(() => {}); // server còn gửi gì cũng bỏ
        break;
      }
    }
    parser.push(decoder.decode());
    parser.end();
  } catch (err) {
    if (err?.name === "AbortError" || signal?.aborted) throw signal?.reason ?? err;
    throw new ChatError(NETWORK_ERROR);
  } finally {
    reader.releaseLock?.();
  }
  if (failure) throw failure;
  // Mất kết nối giữa chừng (server tắt, proxy cắt): stream hết mà không có "done"
  if (!done) throw new ChatError("Mất kết nối giữa chừng. Bạn hỏi lại giúp mình nhé.");
}

// Trạng thái trợ lý: { enabled, ready }. Lỗi mạng -> coi như tắt (ẩn nút chat).
export async function fetchChatStatus() {
  try {
    const res = await fetch("/api/chat/status", { credentials: "include" });
    if (!res.ok) return { enabled: false, ready: false };
    const body = await res.json();
    return { enabled: Boolean(body.enabled), ready: Boolean(body.ready) };
  } catch {
    return { enabled: false, ready: false };
  }
}

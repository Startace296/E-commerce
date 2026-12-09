// Provider giả: không gọi model thật, không tốn tài nguyên.
// - Test: xếp sẵn kịch bản trả lời bằng enqueue() (vd. "lần 1 gọi tool X, lần 2 trả lời Y").
// - Dev giao diện chat khi chưa bật Ollama: AI_PROVIDER=mock trả một câu mẫu, chữ hiện dần.

export const name = 'mock';

export const DEFAULT_REPLY =
  'Xin chào! Đây là câu trả lời mẫu (AI_PROVIDER=mock). Bật Ollama để nhận tư vấn thật.';

const queue = [];
export const calls = [];

// response: { text?, toolCalls?: [{ id?, name, arguments }], error? (AppError sẽ bị throw),
//             wait? (Promise: chờ trước khi trả lời, để test câu hỏi chạy chồng nhau / khách hủy giữa chừng) }
export function enqueue(...responses) {
  queue.push(...responses);
}

export function reset() {
  queue.length = 0;
  calls.length = 0;
}

// Chia chữ thành từng đoạn ngắn để giả hiệu ứng stream
function chunks(text) {
  return text.match(/\S+\s*/g) || [];
}

export async function chat({ messages = [], tools = [], signal, onText, temperature } = {}) {
  calls.push({ messages: structuredClone(messages), tools: tools.map((t) => t.name), temperature });
  if (signal?.aborted) throw signal.reason;

  const next = queue.shift() ?? { text: DEFAULT_REPLY };
  if (next.wait) {
    // Khách hủy trong lúc chờ -> dừng ngay như provider thật
    await new Promise((resolve, reject) => {
      next.wait.then(resolve, reject);
      signal?.addEventListener('abort', () => reject(signal.reason), { once: true });
    });
  }
  if (next.error) throw next.error;

  const text = next.text ?? '';
  for (const piece of chunks(text)) onText?.(piece);

  const toolCalls = (next.toolCalls || []).map((c, i) => ({
    id: c.id || `mock_call_${calls.length}_${i}`,
    name: c.name,
    arguments: c.arguments === undefined ? {} : c.arguments,
  }));
  return { text, toolCalls, usage: { promptTokens: 0, outputTokens: 0, durationMs: 0 } };
}

export async function status() {
  return { provider: name, model: 'mock', ready: true };
}

import { randomUUID } from 'node:crypto';
import { env } from '../../../config/env.js';
import AppError from '../../../utils/AppError.js';

// Gọi model chạy trên máy qua Ollama (POST /api/chat, trả về NDJSON: mỗi dòng 1 object JSON).
// Dùng fetch có sẵn của Node, không cần thư viện. Phần còn lại của app chỉ thấy định dạng chung
// (xem provider.js), nên đổi sang nhà cung cấp khác chỉ cần viết thêm 1 file như file này.

export const name = 'ollama';

export function toOllamaTools(tools = []) {
  return tools.map((t) => ({
    type: 'function',
    function: { name: t.name, description: t.description, parameters: t.parameters },
  }));
}

export function toOllamaMessages(messages = []) {
  return messages.map((m) => {
    if (m.role === 'assistant' && m.toolCalls?.length) {
      return {
        role: 'assistant',
        content: m.content || '',
        tool_calls: m.toolCalls.map((c) => ({ function: { name: c.name, arguments: c.arguments ?? {} } })),
      };
    }
    if (m.role === 'tool') {
      // Kết quả tool: Ollama nhận chuỗi, kèm tên tool để model biết kết quả này của tool nào
      const content = typeof m.content === 'string' ? m.content : JSON.stringify(m.content);
      return { role: 'tool', tool_name: m.toolName, content };
    }
    return { role: m.role, content: m.content ?? '' };
  });
}

// Tham số tool từ model: Ollama thường trả object, một số model/phiên bản trả chuỗi JSON.
// Chuỗi hỏng -> null để vòng lặp agent báo lại cho model, không làm sập request.
export function parseToolArguments(args) {
  if (args && typeof args === 'object' && !Array.isArray(args)) return args;
  if (typeof args === 'string') {
    if (args.trim() === '') return {};
    try {
      const parsed = JSON.parse(args);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }
  return args == null ? {} : null;
}

function toToolCall(raw) {
  const fn = raw?.function || {};
  return { id: raw?.id || `call_${randomUUID()}`, name: fn.name || '', arguments: parseToolArguments(fn.arguments) };
}

function connectionError(err) {
  if (err?.name === 'TimeoutError') {
    return new AppError('Trợ lý AI phản hồi quá lâu, vui lòng thử lại', 504);
  }
  return new AppError(`Không kết nối được Ollama tại ${env.ai.ollama.url}. Ollama đã chạy chưa?`, 503);
}

async function httpError(res) {
  const body = await res.text().catch(() => '');
  let message = body;
  try {
    message = JSON.parse(body).error || body;
  } catch {
    /* body không phải JSON */
  }
  if (res.status === 404 && /not found/i.test(message)) {
    return new AppError(
      `Chưa có model "${env.ai.ollama.model}" trong Ollama. Chạy: ollama pull ${env.ai.ollama.model}`,
      503
    );
  }
  return new AppError(`Ollama báo lỗi (${res.status}): ${message.slice(0, 200)}`, 502);
}

function withTimeout(signal) {
  const timeout = AbortSignal.timeout(env.ai.timeoutSeconds * 1000);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

// Đọc từng dòng NDJSON từ stream. Một dòng có thể bị cắt giữa 2 chunk, nên giữ phần dư lại.
async function* readLines(body) {
  const decoder = new TextDecoder();
  let buffer = '';
  for await (const chunk of body) {
    buffer += decoder.decode(chunk, { stream: true });
    let nl;
    while ((nl = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, nl).trim();
      buffer = buffer.slice(nl + 1);
      if (line) yield line;
    }
  }
  buffer += decoder.decode();
  if (buffer.trim()) yield buffer.trim();
}

/**
 * Gọi model 1 lần. Chữ được đẩy dần qua onText (để stream về trình duyệt).
 * @param {object} p
 * @param {Array} p.messages  [{ role: 'system'|'user'|'assistant'|'tool', content, toolCalls?, toolName? }]
 * @param {Array} [p.tools]   [{ name, description, parameters (JSON Schema) }]
 * @param {AbortSignal} [p.signal]  hủy khi khách đóng trình duyệt
 * @param {(text: string) => void} [p.onText]
 * @param {number} [p.temperature]  độ ngẫu nhiên (thấp = bám dữ liệu hơn); bỏ trống = mặc định của model
 * @param {number} [p.maxTokens]  số token tối đa model được viết; bỏ trống = không giới hạn
 * @returns {Promise<{ text: string, toolCalls: Array<{id, name, arguments}>, usage: object }>}
 */
export async function chat({ messages, tools = [], signal, onText, temperature, maxTokens } = {}) {
  const { url, model, numCtx, keepAlive } = env.ai.ollama;
  const options = { num_ctx: numCtx };
  if (typeof temperature === 'number') options.temperature = temperature;
  if (maxTokens) options.num_predict = maxTokens;
  const body = {
    model,
    messages: toOllamaMessages(messages),
    stream: true,
    keep_alive: keepAlive,
    options,
  };
  if (tools.length) body.tools = toOllamaTools(tools);

  const started = Date.now();
  let res;
  try {
    res = await fetch(`${url}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: withTimeout(signal),
    });
  } catch (err) {
    if (signal?.aborted) throw err; // khách tự hủy: để nơi gọi bỏ qua, không phải lỗi
    throw connectionError(err);
  }
  if (!res.ok) throw await httpError(res);

  let text = '';
  const toolCalls = [];
  let usage = {};
  try {
    for await (const line of readLines(res.body)) {
      let data;
      try {
        data = JSON.parse(line);
      } catch {
        continue; // dòng hỏng: bỏ qua, không làm hỏng cả câu trả lời
      }
      if (data.error) throw new AppError(`Ollama báo lỗi: ${String(data.error).slice(0, 200)}`, 502);

      const piece = data.message?.content;
      if (piece) {
        text += piece;
        onText?.(piece);
      }
      for (const raw of data.message?.tool_calls || []) toolCalls.push(toToolCall(raw));

      if (data.done) {
        usage = {
          promptTokens: data.prompt_eval_count ?? 0,
          outputTokens: data.eval_count ?? 0,
          durationMs: Date.now() - started,
          doneReason: data.done_reason,
        };
      }
    }
  } catch (err) {
    if (err instanceof AppError || signal?.aborted) throw err;
    throw connectionError(err);
  }

  return { text, toolCalls, usage };
}

// Kiểm tra Ollama có chạy và đã có model chưa (dùng cho script kiểm tra và trang trạng thái)
export async function status() {
  const { url, model } = env.ai.ollama;
  let res;
  try {
    res = await fetch(`${url}/api/tags`, { signal: AbortSignal.timeout(5000) });
  } catch {
    return { provider: name, model, ready: false, reason: `Không kết nối được Ollama tại ${url}` };
  }
  if (!res.ok) return { provider: name, model, ready: false, reason: `Ollama trả lỗi ${res.status}` };

  const { models = [] } = await res.json().catch(() => ({}));
  const names = models.map((m) => m.name);
  const wanted = model.includes(':') ? model : `${model}:latest`;
  if (!names.includes(wanted)) {
    return { provider: name, model, ready: false, reason: `Chưa có model. Chạy: ollama pull ${model}`, models: names };
  }
  return { provider: name, model, ready: true };
}

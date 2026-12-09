import AppError from '../../utils/AppError.js';
import { getProvider } from './provider.js';
import { FALLBACK_EMPTY, FALLBACK_WITH_PRODUCTS, FINAL_ANSWER_PROMPT, SYSTEM_PROMPT } from './prompt.js';
import { createTextGuard, parseTextToolCalls } from './textGuard.js';
import { getToolDefinitions, runTool } from './tools/index.js';
import { pickCards, toCards, toModelContent } from './tools/present.js';

// Vòng lặp agent: gọi model -> model muốn gọi tool -> chạy tool -> gửi kết quả lại -> ...
// cho đến khi model trả lời bằng chữ. Có giới hạn để model không lặp mãi.

export const MAX_ROUNDS = 4; // số lần gọi model được phép gọi tool; sau đó bắt trả lời
export const MAX_TOOL_CALLS_PER_ROUND = 3;
export const MAX_HISTORY = 10; // số tin nhắn gần nhất gửi cho model (model chạy máy đọc ~8000 token)
export const MAX_MESSAGE_CHARS = 1000;
export const TEMPERATURE = 0.3; // thấp: bám dữ liệu tool, ít bịa

const LEAK = 'leak'; // lý do hủy request khi model viết lan sang lượt khác

// Lịch sử chat từ client: chỉ nhận user / assistant dạng chữ (client không gửi được role system
// hay tool giả), cắt ngắn, lấy các tin gần nhất, tin đầu phải là của khách.
export function sanitizeHistory(history) {
  const clean = (Array.isArray(history) ? history : [])
    .filter((m) => (m?.role === 'user' || m?.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
    .map((m) => ({ role: m.role, content: m.content.trim().slice(0, MAX_MESSAGE_CHARS) }))
    .slice(-MAX_HISTORY);
  while (clean.length && clean[0].role !== 'user') clean.shift();
  if (!clean.length || clean.at(-1).role !== 'user') {
    throw new AppError('Tin nhắn cuối phải là câu hỏi của khách', 400);
  }
  return clean;
}

// Gọi model 1 lần, chữ đi qua bộ lọc trước khi tới khách
async function callModel(provider, { messages, tools, signal, onEvent }) {
  const controller = new AbortController();
  const linked = signal ? AbortSignal.any([signal, controller.signal]) : controller.signal;
  const guard = createTextGuard((text) => onEvent({ type: 'text', text }), {
    onStop: () => controller.abort(LEAK), // model viết lan: dừng luôn, đỡ tốn thời gian
  });

  let result;
  try {
    result = await provider.chat({
      messages,
      tools,
      signal: linked,
      onText: (piece) => guard.push(piece),
      temperature: TEMPERATURE,
    });
  } catch (err) {
    // Hủy do bộ lọc (không phải do khách) -> giữ phần chữ hợp lệ, coi như xong
    if (!guard.stopped || signal?.aborted) throw err;
    result = { text: guard.raw, toolCalls: [], usage: {} };
  }
  guard.end();

  let { toolCalls } = result;
  // Model viết lần gọi tool thành chữ thay vì tool_calls
  if (!toolCalls.length) {
    toolCalls = parseTextToolCalls(guard.raw).map((c, i) => ({ id: `text_call_${i}`, ...c }));
  }
  return { text: guard.text, toolCalls, usage: result.usage || {} };
}

// Model nhỏ hay tự thêm giới hạn giá khách không hề nói ("kem dưỡng cho da khô" -> maxPrice 500000),
// làm mất sản phẩm hợp lý. Khách chưa ghi con số nào trong cuộc chat thì bỏ bộ lọc giá.
const PRICE_ARGS = ['minPrice', 'maxPrice'];
export function dropInventedPrice(call, userText) {
  if (!call.arguments || typeof call.arguments !== 'object' || /\d/.test(userText)) return call;
  if (!PRICE_ARGS.some((k) => k in call.arguments)) return call;
  const args = { ...call.arguments };
  for (const k of PRICE_ARGS) delete args[k];
  return { ...call, arguments: args };
}

// Model nhỏ hay bỏ mất món khách hỏi: "Da dầu dưới 300k dùng sữa rửa mặt nào?" ->
// search_products({ skinType: 'dau', maxPrice: 300000 }) (không có "sữa rửa mặt"), kết quả lẫn
// toner, kem chống nắng... Thiếu cả query lẫn category thì lấy câu hỏi của khách làm query:
// tool tự tách danh mục / loại da / giá trong câu, tham số model đã điền vẫn được ưu tiên.
export function fillMissingQuery(call, question) {
  if (call.name !== 'search_products' || !call.arguments || typeof call.arguments !== 'object') return call;
  const { query, category } = call.arguments;
  const blank = (v) => typeof v !== 'string' || !v.trim();
  if (!blank(query) || !blank(category) || !question) return call;
  return { ...call, arguments: { ...call.arguments, query: question } };
}

const callKey = (c) => `${c.name}:${JSON.stringify(c.arguments, Object.keys(c.arguments || {}).sort())}`;

/**
 * Trả lời 1 câu hỏi của khách.
 * @param {object} p
 * @param {Array<{role: 'user'|'assistant', content: string}>} p.messages  lịch sử chat, tin cuối là của khách
 * @param {object} [p.ctx]  thông tin server biết (người đang chat...), truyền cho tool
 * @param {AbortSignal} [p.signal]  khách đóng trình duyệt
 * @param {(event: object) => void} [p.onEvent]  sự kiện để stream về trình duyệt:
 *   { type: 'text', text } | { type: 'tool', name, arguments } | { type: 'products', products } | { type: 'done', ... }
 */
export async function runChat({ messages, ctx = {}, signal, onEvent = () => {} } = {}) {
  const provider = getProvider(); // AI tắt -> 503
  const history = sanitizeHistory(messages);
  const convo = [{ role: 'system', content: SYSTEM_PROMPT }, ...history];
  const tools = getToolDefinitions();
  const userText = history
    .filter((m) => m.role === 'user')
    .map((m) => m.content)
    .join('\n');

  const cards = [];
  const toolLog = [];
  const cache = new Map(); // cùng tool + cùng tham số trong 1 câu hỏi: không chạy lại
  const usage = { promptTokens: 0, outputTokens: 0, durationMs: 0 };
  let text = '';
  let rounds = 0;

  const emitText = (piece) => {
    text += piece;
    onEvent({ type: 'text', text: piece });
  };

  for (let round = 1; round <= MAX_ROUNDS + 1; round++) {
    const final = round > MAX_ROUNDS;
    if (final) convo.push({ role: 'system', content: FINAL_ANSWER_PROMPT });

    // Chữ của vòng trước (vd. "Để mình tìm nhé") và vòng này cách nhau 1 dòng trống
    let separated = !text;
    const reply = await callModel(provider, {
      messages: convo,
      tools: final ? [] : tools,
      signal,
      onEvent: (e) => {
        if (!separated) {
          emitText('\n\n');
          separated = true;
        }
        emitText(e.text);
      },
    });
    rounds = round;
    for (const k of Object.keys(usage)) usage[k] += reply.usage[k] || 0;

    if (!reply.toolCalls.length || final) break;

    const calls = reply.toolCalls
      .slice(0, MAX_TOOL_CALLS_PER_ROUND)
      .map((c) => fillMissingQuery(dropInventedPrice(c, userText), history.at(-1).content));
    convo.push({ role: 'assistant', content: reply.text, toolCalls: calls });
    for (const call of calls) onEvent({ type: 'tool', name: call.name, arguments: call.arguments });

    const results = await Promise.all(
      calls.map(async (call) => {
        const key = call.arguments && typeof call.arguments === 'object' ? callKey(call) : null;
        if (key && cache.has(key)) {
          return { ok: false, error: 'Đã gọi tool này với cùng tham số, kết quả ở trên. Hãy trả lời khách.' };
        }
        const result = await runTool(call, ctx);
        if (key) cache.set(key, result);
        return result;
      })
    );
    calls.forEach((call, i) => {
      convo.push({ role: 'tool', toolName: call.name, content: toModelContent(results[i]) });
      cards.push(...toCards(results[i]));
      toolLog.push({ name: call.name, arguments: call.arguments, ok: results[i].ok });
    });
  }

  if (!text.trim()) emitText(cards.length ? FALLBACK_WITH_PRODUCTS : FALLBACK_EMPTY);

  const products = pickCards(cards, text);
  if (products.length) onEvent({ type: 'products', products });
  onEvent({ type: 'done', rounds, usage });

  return { text, products, toolCalls: toolLog, rounds, usage };
}

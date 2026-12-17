import { getAiStatus, getProvider, isAiEnabled } from './provider.js';
import { SYSTEM_PROMPT } from './prompt.js';
import { getToolDefinitions } from './tools/index.js';

// Khởi động sẵn model khi server chạy, để khách đầu tiên không phải chờ khoảng 1 phút.
// Không gắn với request của khách: khách đóng tab / bấm dừng thì Ollama hủy việc nạp và lần sau
// phải nạp lại từ đầu, còn lần nạp này vẫn chạy tiếp.
// Gửi đúng system prompt + tool thật (không chỉ nạp model): lần đọc prompt đầu tiên cũng mất
// vài chục giây, đọc sẵn thì Ollama dùng lại được phần đầu này cho câu hỏi của khách.

/**
 * Không bao giờ throw: AI lỗi thì shop vẫn chạy bình thường.
 * @returns {Promise<{ ok: true, durationMs: number } | { ok: false, reason: string } | null>} null: AI đang tắt
 */
export async function warmUpAi() {
  if (!isAiEnabled()) return null;
  const started = Date.now();
  try {
    const status = await getAiStatus();
    if (!status.ready) return { ok: false, reason: status.reason || 'Model chưa sẵn sàng' };
    await getProvider().chat({
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: 'Xin chào' },
      ],
      tools: getToolDefinitions(),
      maxTokens: 1, // chỉ cần model đọc prompt, không cần câu trả lời
    });
    return { ok: true, durationMs: Date.now() - started };
  } catch (err) {
    return { ok: false, reason: err.message };
  }
}

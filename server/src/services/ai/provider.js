import { env } from '../../config/env.js';
import AppError from '../../utils/AppError.js';
import * as ollama from './providers/ollama.provider.js';
import * as mock from './providers/mock.provider.js';

// Lớp trung gian giữa app và model AI. Mọi provider có cùng 2 hàm:
//   chat({ messages, tools, signal, onText, temperature, maxTokens }) -> { text, toolCalls, usage }
//   status() -> { provider, model, ready, reason? }
// Định dạng tin nhắn chung (không phụ thuộc nhà cung cấp):
//   { role: 'system' | 'user' | 'assistant' | 'tool', content,
//     toolCalls?: [{ id, name, arguments }],   // assistant muốn gọi tool
//     toolName? }                              // role 'tool': kết quả của tool nào
// Thêm nhà cung cấp mới (vd. model trả phí khi deploy demo): viết 1 file trong providers/
// rồi đăng ký vào đây, phần tool / vòng lặp / API / giao diện giữ nguyên.

const providers = { ollama, mock };

export function isAiEnabled() {
  return Boolean(env.ai.provider);
}

export function getProvider() {
  if (!isAiEnabled()) throw new AppError('Trợ lý AI đang tắt', 503);
  return providers[env.ai.provider];
}

// Trạng thái để client biết có hiện nút chat hay không
export async function getAiStatus() {
  if (!isAiEnabled()) return { enabled: false, ready: false };
  return { enabled: true, ...(await getProvider().status()) };
}

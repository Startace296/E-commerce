// POST /api/chat  { messages: [{ role: 'user' | 'assistant', content }] }
// Client giữ lịch sử chat và gửi lại mỗi lần hỏi (server không lưu). Server chỉ dùng
// MAX_HISTORY tin gần nhất (chat.service), nhưng vẫn chặn body quá lớn ngay từ đầu.

export const MAX_MESSAGES = 30;
export const MAX_USER_CHARS = 500; // câu hỏi của khách
export const MAX_ASSISTANT_CHARS = 4000; // câu trả lời cũ của trợ lý (client gửi lại)
const ROLES = ['user', 'assistant'];

export function validateChat(body = {}) {
  const errors = {};
  const { messages } = body ?? {};

  if (!Array.isArray(messages) || messages.length === 0) {
    errors.messages = 'Vui lòng nhập câu hỏi';
    return { errors, data: {} };
  }
  if (messages.length > MAX_MESSAGES) {
    errors.messages = `Cuộc trò chuyện quá dài (tối đa ${MAX_MESSAGES} tin). Hãy bắt đầu cuộc trò chuyện mới.`;
    return { errors, data: {} };
  }

  const clean = [];
  messages.forEach((m, i) => {
    const role = m?.role;
    const content = typeof m?.content === 'string' ? m.content.trim() : null;
    if (!ROLES.includes(role)) {
      errors[`messages.${i}.role`] = 'Vai trò không hợp lệ';
      return;
    }
    const max = role === 'user' ? MAX_USER_CHARS : MAX_ASSISTANT_CHARS;
    if (!content) errors[`messages.${i}.content`] = 'Tin nhắn trống';
    else if (content.length > max) errors[`messages.${i}.content`] = `Tin nhắn tối đa ${max} ký tự`;
    else clean.push({ role, content });
  });

  if (!Object.keys(errors).length && clean.at(-1).role !== 'user') {
    errors.messages = 'Tin nhắn cuối phải là câu hỏi của bạn';
  }
  return { errors, data: { messages: clean } };
}

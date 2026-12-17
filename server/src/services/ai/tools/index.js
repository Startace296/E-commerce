import AppError from '../../../utils/AppError.js';
import { getProduct, getProductTool, searchProducts, searchProductsTool } from './products.tool.js';
import { reportError } from '../../../utils/monitoring.js';

// Danh sách tool của trợ lý AI. Mỗi tool: { definition (gửi cho model), run(args, ctx) }.
// ctx (người dùng đang chat...) do server truyền vào, KHÔNG lấy từ tham số model gửi:
// model có bị khách lừa thì cũng không đọc được dữ liệu của người khác.
// Thêm tool mới: viết hàm + định nghĩa rồi đăng ký vào đây.

const registry = {
  [searchProductsTool.name]: { definition: searchProductsTool, run: searchProducts },
  [getProductTool.name]: { definition: getProductTool, run: getProduct },
};

export const TOOL_NAMES = Object.keys(registry);

// Định nghĩa tool gửi cho provider (thứ tự cố định)
export function getToolDefinitions() {
  return Object.values(registry).map((t) => t.definition);
}

/**
 * Chạy 1 lần gọi tool của model. Không bao giờ throw: lỗi cũng trả về để gửi lại cho model,
 * model đọc lỗi rồi tự sửa (gọi lại với tham số khác) hoặc xin lỗi khách.
 * @returns {Promise<{ ok: true, data: object } | { ok: false, error: string }>}
 */
export async function runTool(call, ctx = {}) {
  const tool = registry[call?.name];
  if (!tool) {
    return { ok: false, error: `Không có tool "${call?.name}". Các tool dùng được: ${TOOL_NAMES.join(', ')}` };
  }
  // Provider đổi tham số hỏng (JSON sai) thành null
  if (call.arguments === null || typeof call.arguments !== 'object' || Array.isArray(call.arguments)) {
    return { ok: false, error: 'Tham số không phải JSON object hợp lệ, hãy gọi lại' };
  }
  try {
    return { ok: true, data: await tool.run(call.arguments, ctx) };
  } catch (err) {
    if (err instanceof AppError && err.statusCode < 500) return { ok: false, error: err.message };
    reportError(err, 'Tool của trợ lý AI lỗi', { area: 'ai', tool: call.name });
    return { ok: false, error: 'Lỗi hệ thống khi chạy tool, hãy xin lỗi khách và thử lại sau' };
  }
}

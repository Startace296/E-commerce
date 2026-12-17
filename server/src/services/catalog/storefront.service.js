import { env } from '../../config/env.js';
import { logger } from '../../utils/logger.js';

// Báo trang khách (Next.js) xóa cache theo tag sau khi admin thay đổi dữ liệu.
// Tag khớp với cacheTag trong client/src/lib/catalog.server.js.
export const TAGS = {
  // Mọi dữ liệu sản phẩm (danh sách, chi tiết, liên quan) đều gắn tag "products"
  product: ['products'],
  // Đổi tên danh mục / thương hiệu thì tên hiện trên thẻ sản phẩm cũng đổi -> xóa cả "products"
  category: ['categories', 'products'],
  brand: ['brands', 'products'],
  all: ['products', 'categories', 'brands'],
};

export const NOTIFY_TIMEOUT_MS = 2000;

export const isStorefrontConfigured = () => Boolean(env.storefront.url && env.storefront.revalidateSecret);

/**
 * Không bao giờ ném lỗi: trang khách sập / chậm không được làm hỏng thao tác của admin
 * (dữ liệu đã lưu DB xong). Khi đó trang khách tự cập nhật lúc cache hết hạn (khoảng 1 phút).
 * Có await (tối đa NOTIFY_TIMEOUT_MS) để khi admin nhận phản hồi thì cache đã được xóa.
 *
 * @returns {Promise<{ ok: boolean, skipped?: boolean, status?: number, error?: string }>}
 */
export async function notifyStorefront(tags) {
  if (!isStorefrontConfigured()) return { ok: false, skipped: true };
  try {
    const res = await fetch(`${env.storefront.url}/internal/revalidate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-revalidate-secret': env.storefront.revalidateSecret },
      body: JSON.stringify({ tags }),
      signal: AbortSignal.timeout(NOTIFY_TIMEOUT_MS),
    });
    if (!res.ok) {
      log(`trang khách trả ${res.status}`);
      return { ok: false, status: res.status };
    }
    return { ok: true, status: res.status };
  } catch (err) {
    log(err.name === 'TimeoutError' ? `quá ${NOTIFY_TIMEOUT_MS}ms không phản hồi` : err.message);
    return { ok: false, error: err.message };
  }
}

function log(message) {
  logger.warn({ reason: message }, 'Không xóa được cache trang khách');
}

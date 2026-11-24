import "server-only";
import { cacheLife, cacheTag } from "next/cache";

// Lấy dữ liệu sản phẩm cho Server Component (trang khách). Gọi thẳng Express bằng fetch,
// không qua axios (axios dành cho trình duyệt, có tự refresh phiên).
//
// 'use cache' + cacheLife(CATALOG_CACHE): cùng tham số thì dùng lại kết quả trong ~1 phút, nhiều
// khách xem cùng trang không gọi API lặp lại. Lỗi (API sập...) không bị cache.
// Admin lưu thì Express gọi POST /internal/revalidate để xóa cache theo tag ngay; nếu không gọi
// được thì trang khách tự cập nhật sau tối đa khoảng 1 phút.
const API = `${process.env.API_URL || "http://localhost:5000"}/api`;

// Khai báo ngay trong code (không dùng profile đặt tên trong next.config.mjs): dev server của
// Next tự khởi động lại khi .env.local đổi có thể mất cấu hình cacheLife -> lỗi "Unknown profile".
// Đơn vị: giây. revalidate 60: sau 1 phút lần xem tiếp theo lấy dữ liệu mới.
export const CATALOG_CACHE = { stale: 30, revalidate: 60, expire: 600 };

async function getJson(path) {
  const res = await fetch(`${API}${path}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`API ${path} trả ${res.status}`);
  return res.json();
}

/** queryString: chuỗi đã làm sạch (toQueryString trong lib/catalog.js), có thể rỗng */
export async function getProducts(queryString = "") {
  "use cache";
  cacheLife(CATALOG_CACHE);
  cacheTag("products");
  const data = await getJson(`/products${queryString ? `?${queryString}` : ""}`);
  return data || { items: [], page: 1, limit: 0, total: 0, totalPages: 0 };
}

/** null nếu không có hoặc đang ẩn */
export async function getProduct(slug) {
  "use cache";
  cacheLife(CATALOG_CACHE);
  cacheTag("products", `product:${slug}`);
  const data = await getJson(`/products/${encodeURIComponent(slug)}`);
  return data?.product ?? null;
}

export async function getRelatedProducts(slug) {
  "use cache";
  cacheLife(CATALOG_CACHE);
  cacheTag("products", `product:${slug}`);
  const data = await getJson(`/products/${encodeURIComponent(slug)}/related`);
  return data?.items ?? [];
}

export async function getCategories() {
  "use cache";
  cacheLife(CATALOG_CACHE);
  cacheTag("categories");
  return (await getJson("/categories"))?.categories ?? [];
}

export async function getBrands() {
  "use cache";
  cacheLife(CATALOG_CACHE);
  cacheTag("brands");
  return (await getJson("/brands"))?.brands ?? [];
}

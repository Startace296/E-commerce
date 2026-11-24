import "server-only";
import { cacheLife, cacheTag } from "next/cache";

// Lấy dữ liệu sản phẩm cho Server Component (trang khách). Gọi thẳng Express bằng fetch,
// không qua axios (axios dành cho trình duyệt, có tự refresh phiên).
//
// 'use cache' + cacheLife("catalog") (next.config.mjs): cùng tham số thì dùng lại kết quả
// trong ~1 phút, nhiều khách xem cùng trang không gọi API lặp lại. Admin sửa sản phẩm thì trang
// khách cập nhật sau tối đa khoảng 1 phút. Lỗi (API sập...) không bị cache.
const API = `${process.env.API_URL || "http://localhost:5000"}/api`;

async function getJson(path) {
  const res = await fetch(`${API}${path}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`API ${path} trả ${res.status}`);
  return res.json();
}

/** queryString: chuỗi đã làm sạch (toQueryString trong lib/catalog.js), có thể rỗng */
export async function getProducts(queryString = "") {
  "use cache";
  cacheLife("catalog");
  cacheTag("products");
  const data = await getJson(`/products${queryString ? `?${queryString}` : ""}`);
  return data || { items: [], page: 1, limit: 0, total: 0, totalPages: 0 };
}

/** null nếu không có hoặc đang ẩn */
export async function getProduct(slug) {
  "use cache";
  cacheLife("catalog");
  cacheTag("products", `product:${slug}`);
  const data = await getJson(`/products/${encodeURIComponent(slug)}`);
  return data?.product ?? null;
}

export async function getRelatedProducts(slug) {
  "use cache";
  cacheLife("catalog");
  cacheTag("products", `product:${slug}`);
  const data = await getJson(`/products/${encodeURIComponent(slug)}/related`);
  return data?.items ?? [];
}

export async function getCategories() {
  "use cache";
  cacheLife("catalog");
  cacheTag("categories");
  return (await getJson("/categories"))?.categories ?? [];
}

export async function getBrands() {
  "use cache";
  cacheLife("catalog");
  cacheTag("brands");
  return (await getJson("/brands"))?.brands ?? [];
}

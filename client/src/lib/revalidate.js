import { timingSafeEqual } from "node:crypto";

// Kiểm tra request xóa cache từ Express (POST /internal/revalidate). Hàm thuần để test được.

// Tag được phép xóa: khớp với cacheTag trong lib/catalog.server.js
const FIXED_TAGS = new Set(["products", "categories", "brands"]);
const PRODUCT_TAG = /^product:[a-z0-9-]{1,200}$/;
export const MAX_TAGS = 20;

export const isAllowedTag = (tag) => typeof tag === "string" && (FIXED_TAGS.has(tag) || PRODUCT_TAG.test(tag));

/** body -> { tags } hoặc { error }. Bỏ trùng. */
export function parseTags(body) {
  const tags = body?.tags;
  if (!Array.isArray(tags) || tags.length === 0) return { error: "Thiếu danh sách tags" };
  if (tags.length > MAX_TAGS) return { error: `Tối đa ${MAX_TAGS} tag mỗi lần` };
  const bad = tags.filter((t) => !isAllowedTag(t));
  if (bad.length) return { error: `Tag không hợp lệ: ${bad.map(String).join(", ").slice(0, 200)}` };
  return { tags: [...new Set(tags)] };
}

/**
 * So khóa bí mật trong header với REVALIDATE_SECRET, thời gian so sánh không phụ thuộc nội dung
 * (chống dò khóa bằng cách đo thời gian phản hồi). Chưa cấu hình khóa -> luôn từ chối.
 */
export function isValidSecret(provided, expected) {
  if (typeof expected !== "string" || expected.length < 16) return false;
  if (typeof provided !== "string") return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

// Hằng số + hàm thuần cho trang khách (danh sách, chi tiết). Không gọi API ở đây.

// Bản sao của SKIN_TYPES ở server/src/models/catalog/Product.js: thêm loại mới thì sửa cả hai
export const SKIN_TYPES = {
  dau: "Da dầu",
  kho: "Da khô",
  "hon-hop": "Da hỗn hợp",
  "nhay-cam": "Da nhạy cảm",
  thuong: "Da thường",
};

export const SORT_OPTIONS = [
  { value: "newest", label: "Mới nhất" },
  { value: "best-selling", label: "Bán chạy" },
  { value: "top-rated", label: "Đánh giá cao" },
  { value: "price-asc", label: "Giá tăng dần" },
  { value: "price-desc", label: "Giá giảm dần" },
  { value: "name-asc", label: "Tên A-Z" },
];
export const DEFAULT_SORT = "newest";

export const PRICE_RANGES = [
  { label: "Dưới 200.000 ₫", maxPrice: 200000 },
  { label: "200.000 ₫ - 500.000 ₫", minPrice: 200000, maxPrice: 500000 },
  { label: "500.000 ₫ - 1.000.000 ₫", minPrice: 500000, maxPrice: 1000000 },
  { label: "Trên 1.000.000 ₫", minPrice: 1000000 },
];

export const PAGE_SIZE = 12;

// Thứ tự tham số trên URL (để URL ổn định, dễ đọc)
const KEYS = ["q", "category", "brand", "skin", "minPrice", "maxPrice", "sort", "page"];
const LIST_KEYS = new Set(["brand", "skin"]);

const first = (v) => (Array.isArray(v) ? v[0] : v);
const cleanStr = (v) => (typeof first(v) === "string" ? first(v).trim() : "");
const cleanList = (v) => {
  const raw = Array.isArray(v) ? v : [v];
  const items = raw
    .filter((x) => typeof x === "string")
    .flatMap((x) => x.split(","))
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean);
  return [...new Set(items)];
};
const cleanInt = (v) => {
  const s = cleanStr(v);
  return /^\d{1,10}$/.test(s) ? Number(s) : null;
};

/**
 * searchParams của trang (object từ Next: giá trị là string hoặc string[]) -> bộ lọc đã làm sạch.
 * Giá trị lạ bị bỏ qua (server cũng tự làm sạch lần nữa).
 */
export function parseFilters(sp = {}) {
  const sort = cleanStr(sp.sort);
  const page = cleanInt(sp.page);
  return {
    q: cleanStr(sp.q).slice(0, 100),
    category: cleanStr(sp.category).toLowerCase(),
    brand: cleanList(sp.brand),
    skin: cleanList(sp.skin).filter((k) => Object.hasOwn(SKIN_TYPES, k)),
    minPrice: cleanInt(sp.minPrice),
    maxPrice: cleanInt(sp.maxPrice),
    sort: SORT_OPTIONS.some((o) => o.value === sort) ? sort : DEFAULT_SORT,
    page: page && page > 0 ? page : 1,
  };
}

/**
 * Bộ lọc -> query string (không có "?"). Bỏ giá trị trống / mặc định để URL gọn:
 * { brand: ["cocoon"], skin: ["dau"] } -> "brand=cocoon&skin=dau"
 * Nhiều giá trị nối bằng dấu phẩy: brand=cocoon,klairs
 */
export function toQueryString(filters) {
  const parts = [];
  for (const key of KEYS) {
    const value = filters[key];
    if (value === null || value === undefined || value === "") continue;
    if (key === "sort" && value === DEFAULT_SORT) continue;
    if (key === "page" && Number(value) <= 1) continue;
    if (LIST_KEYS.has(key)) {
      if (!value.length) continue;
      parts.push(`${key}=${value.map(encodeURIComponent).join(",")}`);
    } else {
      parts.push(`${key}=${encodeURIComponent(value)}`);
    }
  }
  return parts.join("&");
}

/** URL trang danh sách sau khi đổi một phần bộ lọc. Đổi bộ lọc thì về trang 1. */
export function listUrl(filters, changes = {}) {
  const next = { ...filters, page: 1, ...changes };
  const qs = toQueryString(next);
  return qs ? `/products?${qs}` : "/products";
}

/** Bật/tắt một giá trị trong bộ lọc nhiều giá trị (thương hiệu, loại da) */
export function toggleIn(list, value) {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

/** Có bộ lọc nào đang bật không (không tính sắp xếp, trang) */
export function hasActiveFilters(f) {
  return Boolean(f.q || f.category || f.brand.length || f.skin.length || f.minPrice !== null || f.maxPrice !== null);
}

export const isPriceRangeActive = (f, r) => (r.minPrice ?? null) === f.minPrice && (r.maxPrice ?? null) === f.maxPrice;

/** Phần trăm giảm của một biến thể, 0 nếu không giảm */
export function discountPercent(variant) {
  const { price, compareAtPrice } = variant || {};
  if (!compareAtPrice || !(compareAtPrice > price)) return 0;
  return Math.round(((compareAtPrice - price) / compareAtPrice) * 100);
}

/** Mức giảm lớn nhất trong các biến thể (cho nhãn "-x%" trên thẻ sản phẩm) */
export function maxDiscount(product) {
  return Math.max(0, ...(product?.variants || []).map(discountPercent));
}

/** Biến thể chọn sẵn ở trang chi tiết: biến thể còn hàng đầu tiên, hết thì biến thể đầu */
export function defaultVariant(product) {
  const variants = product?.variants || [];
  return variants.find((v) => v.stock > 0) || variants[0] || null;
}

export const LOW_STOCK = 10;

/** Trạng thái tồn kho để hiển thị */
export function stockStatus(stock) {
  if (!stock || stock <= 0) return { tone: "out", label: "Hết hàng" };
  if (stock <= LOW_STOCK) return { tone: "low", label: `Chỉ còn ${stock} sản phẩm` };
  return { tone: "in", label: "Còn hàng" };
}

export const productUrl = (slug) => `/products/${encodeURIComponent(slug)}`;

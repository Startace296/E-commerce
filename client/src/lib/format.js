const vnd = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 });

// 365000 -> "365.000 ₫"
export function formatPrice(value) {
  return typeof value === "number" && Number.isFinite(value) ? vnd.format(value) : "—";
}

// Sản phẩm nhiều biến thể: "165.000 ₫ – 495.000 ₫"
export function formatPriceRange(min, max) {
  if (min === max) return formatPrice(min);
  return `${formatPrice(min)} – ${formatPrice(max)}`;
}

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

// 1536 -> "1,5 KB"; 2_500_000 -> "2,4 MB"
export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB"];
  let value = bytes / 1024;
  let i = 0;
  while (value >= 1024 && i < units.length - 1) {
    value /= 1024;
    i += 1;
  }
  return `${value.toLocaleString("vi-VN", { maximumFractionDigits: 1 })} ${units[i]}`;
}

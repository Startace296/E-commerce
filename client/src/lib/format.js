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

// Rút gọn tiền cho trục biểu đồ / thẻ số: 950000 -> "950 nghìn", 12500000 -> "12,5 tr", 2300000000 -> "2,3 tỷ"
export function formatCompactVnd(value) {
  if (!Number.isFinite(value)) return "—";
  const abs = Math.abs(value);
  const fmt = (n) => n.toLocaleString("vi-VN", { maximumFractionDigits: 1 });
  if (abs >= 1e9) return `${fmt(value / 1e9)} tỷ`;
  if (abs >= 1e6) return `${fmt(value / 1e6)} tr`;
  if (abs >= 1e3) return `${fmt(value / 1e3)} nghìn`;
  return String(value);
}

// "2026-03" -> "T3/26" (nhãn tháng ngắn cho trục biểu đồ)
export function formatMonthShort(key) {
  const [y, m] = String(key).split("-");
  return `T${Number(m)}/${y.slice(2)}`;
}

// "2026-03" -> "Tháng 3/2026"
export function formatMonthLong(key) {
  const [y, m] = String(key).split("-");
  return `Tháng ${Number(m)}/${y}`;
}

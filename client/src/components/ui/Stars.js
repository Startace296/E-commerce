// Hiển thị điểm sao (0 – 5, có phần lẻ): 5 ngôi sao xám, phủ màu vàng theo tỉ lệ điểm.
// Không dùng hook: dùng được trong cả Server Component (thẻ sản phẩm) lẫn Client Component.
const STAR =
  "M10 1.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L10 14.9l-5.2 2.8 1-5.9L1.5 7.7l5.9-.8L10 1.5z";

export function formatRating(value) {
  return (Math.round(value * 10) / 10).toLocaleString("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

export default function Stars({ value = 0, size = 16, className = "" }) {
  const pct = Math.max(0, Math.min(100, (value / 5) * 100));
  const row = (fill) =>
    Array.from({ length: 5 }, (_, i) => (
      <svg key={i} width={size} height={size} viewBox="0 0 20 20" fill={fill} aria-hidden className="shrink-0">
        <path d={STAR} />
      </svg>
    ));
  return (
    <span
      role="img"
      aria-label={`${formatRating(value)} trên 5 sao`}
      className={`relative inline-flex ${className}`}
      data-testid="stars"
    >
      <span className="flex text-zinc-200">{row("currentColor")}</span>
      <span className="absolute inset-0 flex overflow-hidden text-amber-400" style={{ width: `${pct}%` }}>
        {row("currentColor")}
      </span>
    </span>
  );
}

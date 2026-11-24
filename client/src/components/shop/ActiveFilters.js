import Link from "next/link";
import { SKIN_TYPES, listUrl, toggleIn } from "@/lib/catalog";
import { formatPrice } from "@/lib/format";

// Các bộ lọc đang bật dạng "chip", bấm ✕ để bỏ từng cái
export function activeChips(filters, { categories = [], brands = [] } = {}) {
  const nameOf = (list, slug) => list.find((x) => x.slug === slug)?.name || slug;
  const chips = [];
  if (filters.q) chips.push({ key: "q", label: `"${filters.q}"`, href: listUrl(filters, { q: "" }) });
  if (filters.category) {
    chips.push({ key: "category", label: nameOf(categories, filters.category), href: listUrl(filters, { category: "" }) });
  }
  for (const b of filters.brand) {
    chips.push({ key: `brand-${b}`, label: nameOf(brands, b), href: listUrl(filters, { brand: toggleIn(filters.brand, b) }) });
  }
  for (const s of filters.skin) {
    chips.push({ key: `skin-${s}`, label: SKIN_TYPES[s], href: listUrl(filters, { skin: toggleIn(filters.skin, s) }) });
  }
  if (filters.minPrice !== null || filters.maxPrice !== null) {
    const label =
      filters.minPrice !== null && filters.maxPrice !== null
        ? `${formatPrice(filters.minPrice)} - ${formatPrice(filters.maxPrice)}`
        : filters.minPrice !== null
          ? `Từ ${formatPrice(filters.minPrice)}`
          : `Đến ${formatPrice(filters.maxPrice)}`;
    chips.push({ key: "price", label, href: listUrl(filters, { minPrice: null, maxPrice: null }) });
  }
  return chips;
}

export default function ActiveFilters({ filters, categories, brands }) {
  const chips = activeChips(filters, { categories, brands });
  if (!chips.length) return null;
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Bộ lọc đang chọn">
      {chips.map((c) => (
        <li key={c.key}>
          <Link
            href={c.href}
            scroll={false}
            className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs text-rose-700 hover:bg-rose-100"
          >
            {c.label}
            <span aria-hidden>✕</span>
            <span className="sr-only">(bỏ lọc)</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

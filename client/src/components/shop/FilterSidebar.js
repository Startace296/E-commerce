import Link from "next/link";
import Form from "next/form";
import { PRICE_RANGES, SKIN_TYPES, hasActiveFilters, isPriceRangeActive, listUrl, toggleIn } from "@/lib/catalog";

// Thanh lọc bên trái trang /products. Mỗi lựa chọn là một <Link> tới URL mới (bộ lọc nằm trên URL),
// nên chia sẻ / bookmark / nút Back đều giữ đúng bộ lọc, và lọc chạy được cả khi JS chưa tải xong.

function Section({ title, children }) {
  return (
    <section className="border-t border-zinc-200 py-4 first:border-t-0 first:pt-0">
      <h3 className="mb-2 text-sm font-semibold text-zinc-900">{title}</h3>
      {children}
    </section>
  );
}

// Lựa chọn dạng ô vuông (chọn nhiều) hoặc tròn (chọn một)
function Option({ href, active, multi = false, children, testId }) {
  return (
    <Link
      href={href}
      scroll={false}
      aria-current={active ? "true" : undefined}
      data-testid={testId}
      className={`flex items-center gap-2 rounded-md px-2 py-1.5 text-sm transition hover:bg-rose-50 ${
        active ? "font-medium text-rose-700" : "text-zinc-700"
      }`}
    >
      <span
        aria-hidden
        className={`flex h-4 w-4 shrink-0 items-center justify-center border ${multi ? "rounded" : "rounded-full"} ${
          active ? "border-rose-600 bg-rose-600 text-white" : "border-zinc-300 bg-white"
        }`}
      >
        {active && (multi ? <span className="text-[10px] leading-none">✓</span> : <span className="h-1.5 w-1.5 rounded-full bg-white" />)}
      </span>
      {children}
    </Link>
  );
}

export default function FilterSidebar({ filters, categories, brands }) {
  return (
    <div className="text-sm">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-base font-semibold">Bộ lọc</h2>
        {hasActiveFilters(filters) && (
          <Link href={listUrl({ sort: filters.sort }, {})} scroll={false} className="text-xs text-rose-600 hover:underline">
            Xóa tất cả
          </Link>
        )}
      </div>

      <Section title="Danh mục">
        <Option href={listUrl(filters, { category: "" })} active={!filters.category}>
          Tất cả
        </Option>
        {categories.map((c) => (
          <Option
            key={c._id}
            href={listUrl(filters, { category: filters.category === c.slug ? "" : c.slug })}
            active={filters.category === c.slug}
            testId={`filter-category-${c.slug}`}
          >
            {c.name}
          </Option>
        ))}
      </Section>

      <Section title="Loại da">
        {Object.entries(SKIN_TYPES).map(([key, label]) => (
          <Option
            key={key}
            multi
            href={listUrl(filters, { skin: toggleIn(filters.skin, key) })}
            active={filters.skin.includes(key)}
            testId={`filter-skin-${key}`}
          >
            {label}
          </Option>
        ))}
      </Section>

      <Section title="Thương hiệu">
        <div className="max-h-64 overflow-y-auto pr-1">
          {brands.map((b) => (
            <Option
              key={b._id}
              multi
              href={listUrl(filters, { brand: toggleIn(filters.brand, b.slug) })}
              active={filters.brand.includes(b.slug)}
              testId={`filter-brand-${b.slug}`}
            >
              {b.name}
            </Option>
          ))}
        </div>
      </Section>

      <Section title="Khoảng giá">
        {PRICE_RANGES.map((r) => {
          const active = isPriceRangeActive(filters, r);
          return (
            <Option
              key={r.label}
              href={listUrl(filters, active ? { minPrice: null, maxPrice: null } : { minPrice: r.minPrice ?? null, maxPrice: r.maxPrice ?? null })}
              active={active}
            >
              {r.label}
            </Option>
          );
        })}

        {/* Khoảng giá tự nhập: form GET giữ nguyên các bộ lọc khác bằng input ẩn */}
        <Form action="/products" scroll={false} className="mt-3 flex items-end gap-2" aria-label="Khoảng giá tự chọn">
          {filters.q && <input type="hidden" name="q" value={filters.q} />}
          {filters.category && <input type="hidden" name="category" value={filters.category} />}
          {filters.brand.length > 0 && <input type="hidden" name="brand" value={filters.brand.join(",")} />}
          {filters.skin.length > 0 && <input type="hidden" name="skin" value={filters.skin.join(",")} />}
          {filters.sort !== "newest" && <input type="hidden" name="sort" value={filters.sort} />}
          <label className="flex-1">
            <span className="sr-only">Giá từ</span>
            <input
              name="minPrice"
              type="number"
              min="0"
              step="1000"
              inputMode="numeric"
              placeholder="Từ"
              defaultValue={filters.minPrice ?? ""}
              className="w-full rounded-md border border-zinc-300 px-2 py-1.5 text-sm"
            />
          </label>
          <label className="flex-1">
            <span className="sr-only">Giá đến</span>
            <input
              name="maxPrice"
              type="number"
              min="0"
              step="1000"
              inputMode="numeric"
              placeholder="Đến"
              defaultValue={filters.maxPrice ?? ""}
              className="w-full rounded-md border border-zinc-300 px-2 py-1.5 text-sm"
            />
          </label>
          <button type="submit" className="rounded-md bg-zinc-900 px-3 py-1.5 text-sm text-white hover:bg-zinc-700">
            Lọc
          </button>
        </Form>
      </Section>
    </div>
  );
}

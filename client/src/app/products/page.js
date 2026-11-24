import { Suspense } from "react";
import Link from "next/link";
import FilterSidebar from "@/components/shop/FilterSidebar";
import ActiveFilters from "@/components/shop/ActiveFilters";
import SortSelect from "@/components/shop/SortSelect";
import Pagination from "@/components/shop/Pagination";
import ProductGrid, { ProductGridSkeleton } from "@/components/shop/ProductGrid";
import { PAGE_SIZE, hasActiveFilters, listUrl, parseFilters, toQueryString } from "@/lib/catalog";
import { getBrands, getCategories, getProducts } from "@/lib/catalog.server";

export const metadata = {
  title: "Sản phẩm",
  description: "Mỹ phẩm chính hãng: lọc theo danh mục, thương hiệu, loại da và khoảng giá.",
};

// Trang danh sách: bộ lọc nằm trên URL (?brand=cocoon&skin=dau). searchParams là dữ liệu
// lúc request nên được đọc bên trong <Suspense> (yêu cầu của cacheComponents).
export default function ProductsPage({ searchParams }) {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
      <nav aria-label="Breadcrumb" className="mb-4 text-sm text-zinc-500">
        <Link href="/" className="hover:text-rose-600">
          Trang chủ
        </Link>{" "}
        / <span className="text-zinc-800">Sản phẩm</span>
      </nav>
      <Suspense fallback={<ListingSkeleton />}>
        <Listing searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

function heading(filters, categories) {
  if (filters.q) return `Kết quả cho "${filters.q}"`;
  const category = categories.find((c) => c.slug === filters.category);
  return category ? category.name : "Tất cả sản phẩm";
}

async function Listing({ searchParams }) {
  const filters = parseFilters(await searchParams);
  const apiQuery = [toQueryString(filters), `limit=${PAGE_SIZE}`].filter(Boolean).join("&");
  const [data, categories, brands] = await Promise.all([getProducts(apiQuery), getCategories(), getBrands()]);

  return (
    <div className="flex flex-col gap-6 lg:flex-row">
      {/* Mobile: thanh lọc gập lại sau nút "Bộ lọc" (checkbox + CSS, không cần JS); desktop: luôn hiện bên trái */}
      <aside className="lg:w-60 lg:shrink-0">
        <input id="filter-toggle" type="checkbox" className="peer sr-only" />
        <label
          htmlFor="filter-toggle"
          className="flex cursor-pointer items-center justify-between rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium lg:hidden"
        >
          Bộ lọc {hasActiveFilters(filters) && <span className="rounded-full bg-rose-600 px-2 text-xs text-white">đang lọc</span>}
        </label>
        <div className="mt-3 hidden rounded-xl border border-zinc-200 bg-white p-4 peer-checked:block lg:sticky lg:top-4 lg:mt-0 lg:block">
          <FilterSidebar filters={filters} categories={categories} brands={brands} />
        </div>
      </aside>

      <section className="min-w-0 flex-1" aria-labelledby="listing-heading">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 id="listing-heading" className="text-2xl font-semibold tracking-tight">
              {heading(filters, categories)}
            </h1>
            <p className="mt-1 text-sm text-zinc-500" data-testid="result-count">
              {data.total} sản phẩm
            </p>
          </div>
          <SortSelect filters={filters} />
        </div>

        <div className="mb-4">
          <ActiveFilters filters={filters} categories={categories} brands={brands} />
        </div>

        {data.items.length ? (
          <>
            <ProductGrid products={data.items} priorityCount={4} columns="sm:grid-cols-3" />
            <Pagination filters={filters} page={data.page} totalPages={data.totalPages} />
          </>
        ) : (
          <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-10 text-center">
            <p className="font-medium text-zinc-800">Không tìm thấy sản phẩm phù hợp</p>
            <p className="mt-1 text-sm text-zinc-500">Thử bỏ bớt bộ lọc hoặc tìm với từ khóa khác.</p>
            {(hasActiveFilters(filters) || filters.page > 1) && (
              <Link href={listUrl({ sort: filters.sort })} className="mt-4 inline-block text-sm font-medium text-rose-600 hover:underline">
                Xem tất cả sản phẩm
              </Link>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

function ListingSkeleton() {
  return (
    <div className="flex flex-col gap-6 lg:flex-row" aria-busy="true">
      <div className="hidden h-96 animate-pulse rounded-xl bg-zinc-100 lg:block lg:w-60" />
      <div className="flex-1">
        <div className="mb-6 h-8 w-56 animate-pulse rounded bg-zinc-100" />
        <ProductGridSkeleton count={6} columns="sm:grid-cols-3" />
      </div>
    </div>
  );
}

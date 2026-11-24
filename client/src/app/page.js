import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import ProductGrid, { ProductGridSkeleton } from "@/components/shop/ProductGrid";
import { SKIN_TYPES, listUrl } from "@/lib/catalog";
import { getBrands, getProducts } from "@/lib/catalog.server";

const HOME_LIMIT = 8;
const EMPTY = { brand: [], skin: [] };

// Trang chủ: banner tĩnh (có sẵn trong HTML ngay), các khối sản phẩm / thương hiệu tải riêng
// trong <Suspense>. connection(): chỉ lấy dữ liệu khi có khách truy cập, không lấy lúc
// `next build` (build không phụ thuộc Express đang chạy). Dữ liệu vẫn được cache ~1 phút
// trong catalog.server.js nên không gọi API mỗi lần.
export default function Home() {
  return (
    <main className="flex-1">
      <Banner />
      <div className="mx-auto flex max-w-6xl flex-col gap-14 px-4 py-12">
        <Section title="Sản phẩm mới" href={listUrl(EMPTY, { sort: "newest" })}>
          <Suspense fallback={<ProductGridSkeleton count={HOME_LIMIT} />}>
            <ProductSection sort="newest" testId="new-products" />
          </Suspense>
        </Section>
        <Section title="Bán chạy" href={listUrl(EMPTY, { sort: "best-selling" })}>
          <Suspense fallback={<ProductGridSkeleton count={HOME_LIMIT} />}>
            <ProductSection sort="best-selling" testId="best-sellers" />
          </Suspense>
        </Section>
        <Section title="Thương hiệu" href="/products">
          <Suspense fallback={<div className="h-40 animate-pulse rounded-xl bg-zinc-100" />}>
            <BrandSection />
          </Suspense>
        </Section>
      </div>
    </main>
  );
}

function Banner() {
  return (
    <section className="bg-gradient-to-br from-rose-50 via-white to-amber-50">
      <div className="mx-auto grid max-w-6xl items-center gap-8 px-4 py-14 md:grid-cols-[1.3fr_1fr] md:py-20">
        <div>
          <p className="text-sm font-semibold uppercase tracking-widest text-rose-600">Mỹ phẩm chính hãng</p>
          <h1 className="mt-3 text-4xl font-bold leading-tight tracking-tight text-zinc-900 sm:text-5xl">
            Chăm sóc làn da theo cách của bạn
          </h1>
          <p className="mt-4 max-w-lg text-zinc-600">
            Hơn 40 sản phẩm chăm sóc da, trang điểm và nước hoa từ các thương hiệu được yêu thích. Lọc theo loại da để tìm
            đúng sản phẩm phù hợp.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link
              href="/products"
              className="rounded-lg bg-rose-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-rose-700"
            >
              Mua sắm ngay
            </Link>
            <Link
              href={listUrl(EMPTY, { sort: "best-selling" })}
              className="rounded-lg border border-zinc-300 bg-white px-5 py-3 text-sm font-semibold text-zinc-800 transition hover:border-rose-300"
            >
              Xem sản phẩm bán chạy
            </Link>
          </div>
        </div>
        <div className="rounded-2xl border border-rose-100 bg-white/80 p-6 shadow-sm">
          <p className="font-semibold text-zinc-900">Tìm theo loại da</p>
          <p className="mt-1 text-sm text-zinc-500">Chọn loại da của bạn để xem sản phẩm phù hợp</p>
          <ul className="mt-4 grid grid-cols-2 gap-2">
            {Object.entries(SKIN_TYPES).map(([key, label]) => (
              <li key={key}>
                <Link
                  href={listUrl(EMPTY, { skin: [key] })}
                  className="block rounded-lg border border-zinc-200 px-3 py-2.5 text-center text-sm font-medium text-zinc-700 transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700"
                >
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

function Section({ title, href, children }) {
  return (
    <section>
      <div className="mb-5 flex items-end justify-between">
        <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
        <Link href={href} className="text-sm font-medium text-rose-600 hover:underline">
          Xem tất cả →
        </Link>
      </div>
      {children}
    </section>
  );
}

async function ProductSection({ sort, testId }) {
  await connection();
  const { items } = await getProducts(`sort=${sort}&limit=${HOME_LIMIT}`);
  if (!items.length) return <p className="text-sm text-zinc-500">Chưa có sản phẩm.</p>;
  return (
    <div data-testid={testId}>
      <ProductGrid products={items} />
    </div>
  );
}

async function BrandSection() {
  await connection();
  const brands = await getBrands();
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6" data-testid="brands">
      {brands.map((b) => (
        <li key={b._id}>
          <Link
            href={listUrl(EMPTY, { brand: [b.slug] })}
            className="flex h-20 items-center justify-center rounded-xl border border-zinc-200 bg-white px-3 text-center text-sm font-semibold text-zinc-700 transition hover:border-rose-300 hover:text-rose-700"
          >
            {b.name}
          </Link>
        </li>
      ))}
    </ul>
  );
}

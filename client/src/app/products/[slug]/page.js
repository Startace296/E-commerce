import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import ProductGallery from "@/components/shop/ProductGallery";
import ProductPurchase from "@/components/shop/ProductPurchase";
import ProductTabs from "@/components/shop/ProductTabs";
import ProductReviews from "@/components/shop/ProductReviews";
import Stars, { formatRating } from "@/components/ui/Stars";
import ProductGrid, { ProductGridSkeleton } from "@/components/shop/ProductGrid";
import { SKIN_TYPES, listUrl } from "@/lib/catalog";
import { getProduct, getRelatedProducts } from "@/lib/catalog.server";

const EMPTY_FILTERS = { brand: [], skin: [] };

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const product = await getProduct(slug);
  if (!product) return { title: "Không tìm thấy sản phẩm" };
  const description = (product.description || product.name).slice(0, 160);
  return {
    title: product.name,
    description,
    openGraph: {
      title: product.name,
      description,
      images: product.images?.[0]?.url ? [product.images[0].url] : undefined,
    },
  };
}

// params là dữ liệu lúc request: đọc trong <Suspense> (cacheComponents)
export default function ProductPage({ params }) {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
      <Suspense fallback={<DetailSkeleton />}>
        <ProductDetail params={params} />
      </Suspense>
    </main>
  );
}

async function ProductDetail({ params }) {
  const { slug } = await params;
  const product = await getProduct(slug);
  if (!product) notFound();

  const { category, brand } = product;

  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-4 text-sm text-zinc-500">
        <Link href="/" className="hover:text-rose-600">
          Trang chủ
        </Link>{" "}
        /{" "}
        <Link href="/products" className="hover:text-rose-600">
          Sản phẩm
        </Link>
        {category && (
          <>
            {" "}
            /{" "}
            <Link href={listUrl(EMPTY_FILTERS, { category: category.slug })} className="hover:text-rose-600">
              {category.name}
            </Link>
          </>
        )}
      </nav>

      <div className="grid gap-8 lg:grid-cols-2">
        <ProductGallery images={product.images} name={product.name} />

        <div className="flex flex-col gap-5">
          <div>
            {brand && (
              <Link
                href={listUrl(EMPTY_FILTERS, { brand: [brand.slug] })}
                className="text-sm font-semibold uppercase tracking-wide text-zinc-500 hover:text-rose-600"
              >
                {brand.name}
              </Link>
            )}
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-900 sm:text-3xl">{product.name}</h1>
            {(product.ratingCount > 0 || product.soldCount > 0) && (
              <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-zinc-500">
                {product.ratingCount > 0 && (
                  <a href="#reviews" className="inline-flex items-center gap-1.5 hover:text-rose-600">
                    <span className="font-medium text-zinc-800">{formatRating(product.ratingAvg)}</span>
                    <Stars value={product.ratingAvg} size={15} />
                    <span>({product.ratingCount} đánh giá)</span>
                  </a>
                )}
                {product.soldCount > 0 && <span>Đã bán {product.soldCount.toLocaleString("vi-VN")}</span>}
              </p>
            )}
          </div>

          <ProductPurchase product={product} />

          {product.skinTypes?.length > 0 && (
            <div>
              <p className="mb-2 text-sm font-medium text-zinc-800">Phù hợp với</p>
              <ul className="flex flex-wrap gap-2">
                {product.skinTypes.map((k) => (
                  <li key={k}>
                    <Link
                      href={listUrl(EMPTY_FILTERS, { skin: [k] })}
                      className="inline-block rounded-full bg-zinc-100 px-3 py-1 text-xs text-zinc-700 hover:bg-rose-50 hover:text-rose-700"
                    >
                      {SKIN_TYPES[k] || k}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      <section className="mt-10 rounded-2xl border border-zinc-200 bg-white px-5">
        <ProductTabs product={product} />
      </section>

      <ProductReviews slug={product.slug} />

      <section className="mt-12" aria-labelledby="related-heading">
        <h2 id="related-heading" className="mb-4 text-xl font-semibold tracking-tight">
          Sản phẩm liên quan
        </h2>
        <Suspense fallback={<ProductGridSkeleton count={4} />}>
          <Related slug={slug} />
        </Suspense>
      </section>
    </>
  );
}

async function Related({ slug }) {
  const items = await getRelatedProducts(slug);
  if (!items.length) return <p className="text-sm text-zinc-500">Chưa có sản phẩm liên quan.</p>;
  return <ProductGrid products={items.slice(0, 8)} />;
}

function DetailSkeleton() {
  return (
    <div className="grid gap-8 lg:grid-cols-2" aria-busy="true">
      <div className="aspect-square animate-pulse rounded-2xl bg-zinc-100" />
      <div className="space-y-4">
        <div className="h-4 w-24 animate-pulse rounded bg-zinc-100" />
        <div className="h-8 w-4/5 animate-pulse rounded bg-zinc-100" />
        <div className="h-10 w-40 animate-pulse rounded bg-zinc-100" />
        <div className="h-10 w-full animate-pulse rounded bg-zinc-100" />
      </div>
    </div>
  );
}

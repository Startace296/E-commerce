import Link from "next/link";
import CatalogImage from "@/components/ui/CatalogImage";
import Stars from "@/components/ui/Stars";
import { formatPrice } from "@/lib/format";
import { maxDiscount, productUrl } from "@/lib/catalog";

// Thẻ sản phẩm trong lưới (trang chủ, danh sách, liên quan). Không dùng hook: dùng được
// trong cả Server Component lẫn Client Component.
export default function ProductCard({ product, priority = false }) {
  const discount = maxDiscount(product);
  const outOfStock = !(product.totalStock > 0);
  const image = product.images?.[0]?.url;
  const multiPrice = product.minPrice !== product.maxPrice;

  return (
    <Link
      href={productUrl(product.slug)}
      className="group flex flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white transition hover:border-rose-300 hover:shadow-sm"
      data-testid="product-card"
    >
      <div className="relative aspect-square bg-zinc-50">
        {image && (
          <CatalogImage
            src={image}
            alt={product.name}
            fill
            priority={priority}
            sizes="(min-width: 1024px) 240px, (min-width: 640px) 33vw, 50vw"
            className={`object-cover transition group-hover:scale-[1.02] ${outOfStock ? "opacity-60" : ""}`}
          />
        )}
        <div className="absolute left-2 top-2 flex flex-col gap-1">
          {discount > 0 && (
            <span className="rounded bg-rose-600 px-1.5 py-0.5 text-xs font-semibold text-white">-{discount}%</span>
          )}
          {outOfStock && (
            <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-xs font-medium text-white">Hết hàng</span>
          )}
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3">
        {product.brand?.name && (
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">{product.brand.name}</p>
        )}
        <h3 className="line-clamp-2 text-sm font-medium text-zinc-900 group-hover:text-rose-700">{product.name}</h3>
        <div className="mt-auto pt-1">
          <p className="font-semibold text-rose-700">
            {multiPrice && <span className="mr-1 text-xs font-normal text-zinc-500">Từ</span>}
            {formatPrice(product.minPrice)}
          </p>
          {(product.ratingCount > 0 || product.soldCount > 0) && (
            <p className="flex items-center gap-1.5 text-xs text-zinc-500">
              {product.ratingCount > 0 && (
                <>
                  <Stars value={product.ratingAvg} size={12} />
                  <span>({product.ratingCount})</span>
                </>
              )}
              {product.soldCount > 0 && <span>Đã bán {product.soldCount.toLocaleString("vi-VN")}</span>}
            </p>
          )}
        </div>
      </div>
    </Link>
  );
}

import ProductCard from "./ProductCard";

// Lưới thẻ sản phẩm. priorityCount: số ảnh đầu tải ngay (ảnh nằm trong màn hình đầu tiên)
export default function ProductGrid({ products, priorityCount = 0, columns = "sm:grid-cols-3 lg:grid-cols-4" }) {
  return (
    <ul className={`grid grid-cols-2 gap-3 sm:gap-4 ${columns}`}>
      {products.map((p, i) => (
        <li key={p._id}>
          <ProductCard product={p} priority={i < priorityCount} />
        </li>
      ))}
    </ul>
  );
}

export function ProductGridSkeleton({ count = 8, columns = "sm:grid-cols-3 lg:grid-cols-4" }) {
  return (
    <ul className={`grid grid-cols-2 gap-3 sm:gap-4 ${columns}`} aria-hidden>
      {Array.from({ length: count }, (_, i) => (
        <li key={i} className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
          <div className="aspect-square animate-pulse bg-zinc-100" />
          <div className="space-y-2 p-3">
            <div className="h-3 w-1/3 animate-pulse rounded bg-zinc-100" />
            <div className="h-4 w-4/5 animate-pulse rounded bg-zinc-100" />
            <div className="h-4 w-1/2 animate-pulse rounded bg-zinc-100" />
          </div>
        </li>
      ))}
    </ul>
  );
}

import Link from "next/link";

export default function ProductNotFound() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-3 py-16 text-center">
      <p className="text-5xl">🔍</p>
      <h1 className="text-xl font-semibold">Không tìm thấy sản phẩm</h1>
      <p className="text-sm text-zinc-500">Sản phẩm không tồn tại hoặc đã ngừng kinh doanh.</p>
      <Link href="/products" className="mt-2 rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700">
        Xem sản phẩm khác
      </Link>
    </div>
  );
}

import CartView from "@/components/cart/CartView";

export const metadata = { title: "Giỏ hàng" };

// Không cần đăng nhập: khách chưa đăng nhập xem giỏ lưu ở trình duyệt (đặt hàng mới cần đăng nhập)
export default function CartPage() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
      <h1 className="mb-6 text-2xl font-semibold tracking-tight">Giỏ hàng</h1>
      <CartView />
    </main>
  );
}

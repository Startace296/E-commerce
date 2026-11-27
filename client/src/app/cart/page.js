import { Suspense } from "react";
import AuthGuard from "@/components/auth/AuthGuard";
import CartView from "@/components/cart/CartView";

export const metadata = { title: "Giỏ hàng" };

export default function CartPage() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
      <h1 className="mb-6 text-2xl font-semibold tracking-tight">Giỏ hàng</h1>
      <Suspense>
        <AuthGuard>
          <CartView />
        </AuthGuard>
      </Suspense>
    </main>
  );
}

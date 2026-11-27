import { Suspense } from "react";
import AuthGuard from "@/components/auth/AuthGuard";
import OrderList from "@/components/orders/OrderList";

export const metadata = { title: "Đơn hàng của tôi" };

export default function OrdersPage() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8">
      <h1 className="mb-6 text-2xl font-semibold tracking-tight">Đơn hàng của tôi</h1>
      <Suspense>
        <AuthGuard>
          <OrderList />
        </AuthGuard>
      </Suspense>
    </main>
  );
}

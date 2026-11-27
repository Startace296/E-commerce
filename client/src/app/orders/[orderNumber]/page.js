import { Suspense } from "react";
import AuthGuard from "@/components/auth/AuthGuard";
import OrderDetail from "@/components/orders/OrderDetail";

export const metadata = { title: "Chi tiết đơn hàng" };

// Route động: useParams trong OrderDetail cần nằm trong Suspense (cacheComponents)
export default function OrderPage() {
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">
      <Suspense>
        <AuthGuard>
          <OrderDetail />
        </AuthGuard>
      </Suspense>
    </main>
  );
}

import { Suspense } from "react";
import AuthGuard from "@/components/auth/AuthGuard";
import OrderSuccess from "@/components/orders/OrderSuccess";

export const metadata = { title: "Đặt hàng thành công" };

// useSearchParams (?order=...) cần nằm trong Suspense
export default function OrderSuccessPage() {
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-10">
      <Suspense>
        <AuthGuard>
          <OrderSuccess />
        </AuthGuard>
      </Suspense>
    </main>
  );
}

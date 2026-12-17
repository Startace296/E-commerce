import { Suspense } from "react";
import AuthGuard from "@/components/auth/AuthGuard";
import VerifyEmailNotice from "@/components/auth/VerifyEmailNotice";
import CheckoutForm from "@/components/checkout/CheckoutForm";

export const metadata = { title: "Thanh toán" };

export default function CheckoutPage() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
      <h1 className="mb-6 text-2xl font-semibold tracking-tight">Thanh toán</h1>
      <Suspense>
        <AuthGuard>
          <VerifyEmailNotice className="mb-6" />
          <CheckoutForm />
        </AuthGuard>
      </Suspense>
    </main>
  );
}

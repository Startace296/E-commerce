import { Suspense } from "react";
import AuthCard, { FormSkeleton } from "@/components/auth/AuthCard";
import VerifyEmail from "@/components/auth/VerifyEmail";

export const metadata = { title: "Xác thực email", robots: { index: false } };

export default function VerifyEmailPage() {
  return (
    <AuthCard title="Xác thực email">
      <Suspense fallback={<FormSkeleton />}>
        <VerifyEmail />
      </Suspense>
    </AuthCard>
  );
}

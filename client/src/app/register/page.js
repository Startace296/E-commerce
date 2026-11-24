import { Suspense } from "react";
import AuthCard, { FormSkeleton } from "@/components/auth/AuthCard";
import RegisterForm from "@/components/auth/RegisterForm";

export const metadata = { title: "Đăng ký" };

export default function RegisterPage() {
  return (
    <AuthCard title="Tạo tài khoản" subtitle="Đăng ký để mua sắm và theo dõi đơn hàng">
      <Suspense fallback={<FormSkeleton />}>
        <RegisterForm />
      </Suspense>
    </AuthCard>
  );
}

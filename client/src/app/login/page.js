import { Suspense } from "react";
import AuthCard, { FormSkeleton } from "@/components/auth/AuthCard";
import LoginForm from "@/components/auth/LoginForm";

export const metadata = { title: "Đăng nhập" };

export default function LoginPage() {
  return (
    <AuthCard title="Đăng nhập" subtitle="Chào mừng bạn quay lại Cosmetics Shop">
      {/* LoginForm đọc ?redirect= bằng useSearchParams nên cần Suspense */}
      <Suspense fallback={<FormSkeleton />}>
        <LoginForm />
      </Suspense>
    </AuthCard>
  );
}

import { Suspense } from "react";
import AuthCard, { FormSkeleton } from "@/components/auth/AuthCard";
import ResetPasswordForm from "@/components/auth/ResetPasswordForm";

export const metadata = { title: "Đặt lại mật khẩu", robots: { index: false } };

export default function ResetPasswordPage() {
  return (
    <AuthCard title="Đặt lại mật khẩu" subtitle="Sau khi đổi, mọi thiết bị đang đăng nhập sẽ bị đăng xuất">
      {/* ResetPasswordForm đọc ?token= bằng useSearchParams nên cần Suspense */}
      <Suspense fallback={<FormSkeleton />}>
        <ResetPasswordForm />
      </Suspense>
    </AuthCard>
  );
}

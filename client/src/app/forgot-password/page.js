import AuthCard from "@/components/auth/AuthCard";
import ForgotPasswordForm from "@/components/auth/ForgotPasswordForm";

export const metadata = { title: "Quên mật khẩu" };

export default function ForgotPasswordPage() {
  return (
    <AuthCard title="Quên mật khẩu" subtitle="Nhập email của tài khoản, chúng tôi sẽ gửi link để bạn đặt mật khẩu mới">
      <ForgotPasswordForm />
    </AuthCard>
  );
}

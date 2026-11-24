import AuthGuard from "@/components/auth/AuthGuard";
import ProfileInfo from "@/components/auth/ProfileInfo";

export const metadata = { title: "Tài khoản của tôi" };

// Trang mẫu cho route bảo vệ: chưa đăng nhập -> chuyển về /login?redirect=/profile
export default function ProfilePage() {
  return (
    <AuthGuard>
      <ProfileInfo />
    </AuthGuard>
  );
}

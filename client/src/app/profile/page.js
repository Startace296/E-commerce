import AuthGuard from "@/components/auth/AuthGuard";
import ProfileInfo from "@/components/auth/ProfileInfo";

export const metadata = { title: "Tài khoản của tôi" };

export default function ProfilePage() {
  return (
    <AuthGuard>
      <ProfileInfo />
    </AuthGuard>
  );
}

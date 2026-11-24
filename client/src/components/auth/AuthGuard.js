"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuthStore } from "@/store/authStore";
import { loginUrl } from "@/lib/redirect";

function Loading() {
  return (
    <div className="flex flex-1 items-center justify-center p-8">
      <p className="text-sm text-zinc-500">Đang kiểm tra đăng nhập...</p>
    </div>
  );
}

// Lớp bảo vệ thứ 2 ở trình duyệt (lớp 1 là src/proxy.js chạy trên server).
// Cần thiết khi cookie còn nhưng phiên đã hết hạn, hoặc khi người dùng đăng xuất
// trong lúc đang ở trang bảo vệ.
// adminOnly: đăng nhập rồi nhưng không phải admin -> về trang chủ.
export default function AuthGuard({ children, adminOnly = false }) {
  const router = useRouter();
  const pathname = usePathname();
  const status = useAuthStore((s) => s.status);
  const role = useAuthStore((s) => s.user?.role);

  const allowed = status === "authenticated" && (!adminOnly || role === "admin");

  useEffect(() => {
    if (status === "unauthenticated") router.replace(loginUrl(pathname));
    else if (status === "authenticated" && adminOnly && role !== "admin") router.replace("/");
  }, [status, role, adminOnly, pathname, router]);

  if (!allowed) return <Loading />;
  return children;
}

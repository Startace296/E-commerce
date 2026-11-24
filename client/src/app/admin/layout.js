import { Suspense } from "react";
import AuthGuard from "@/components/auth/AuthGuard";
import AdminSidebar from "@/components/admin/AdminSidebar";

export const metadata = {
  title: { default: "Quản trị", template: "%s | Quản trị Cosmetics Shop" },
};

function Loading() {
  return (
    <div className="flex flex-1 items-center justify-center p-8">
      <p className="text-sm text-zinc-500">Đang tải trang quản trị...</p>
    </div>
  );
}

// Mọi trang /admin/*: proxy.js chặn khi chưa có cookie (server), AuthGuard adminOnly chặn
// user thường (trình duyệt), và API /api/admin/* tự kiểm tra lại quyền admin.
//
// Suspense: AuthGuard và AdminSidebar đọc usePathname(); với route động như
// /admin/products/[id]/edit giá trị này chỉ có lúc request (cacheComponents) nên phải
// nằm trong Suspense, nếu không build sẽ lỗi.
export default function AdminLayout({ children }) {
  return (
    <Suspense fallback={<Loading />}>
      <AuthGuard adminOnly>
        <div className="flex flex-1 flex-col bg-zinc-50 md:flex-row">
          <AdminSidebar />
          <main className="flex-1">{children}</main>
        </div>
      </AuthGuard>
    </Suspense>
  );
}

import AdminUserDetail from "@/components/admin/AdminUserDetail";

export const metadata = { title: "Chi tiết người dùng" };

// useParams trong AdminUserDetail: layout admin đã bọc Suspense
export default function AdminUserPage() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 md:px-8">
      <AdminUserDetail />
    </div>
  );
}

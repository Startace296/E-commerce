import AdminPage from "@/components/admin/AdminPage";
import AdminUserTable from "@/components/admin/AdminUserTable";

export const metadata = { title: "Người dùng" };

export default function AdminUsersPage() {
  return (
    <AdminPage title="Người dùng" description="Xem khách hàng, số đơn, số tiền đã chi; khóa hoặc mở khóa tài khoản">
      <AdminUserTable />
    </AdminPage>
  );
}

import AdminPage from "@/components/admin/AdminPage";
import AdminOrderTable from "@/components/admin/AdminOrderTable";

export const metadata = { title: "Đơn hàng" };

export default function AdminOrdersPage() {
  return (
    <AdminPage title="Đơn hàng" description="Xác nhận, giao hàng, hủy đơn (hủy thì hoàn kho và báo khách qua email)">
      <AdminOrderTable />
    </AdminPage>
  );
}

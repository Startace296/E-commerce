import AdminPage from "@/components/admin/AdminPage";
import AdminDashboard from "@/components/admin/AdminDashboard";

export const metadata = { title: "Tổng quan" };

export default function AdminHomePage() {
  return (
    <AdminPage title="Tổng quan" description="Doanh thu, đơn hàng, khách hàng và sản phẩm bán chạy">
      <AdminDashboard />
    </AdminPage>
  );
}

import AdminPage from "@/components/admin/AdminPage";
import AdminCoupons from "@/components/admin/AdminCoupons";

export const metadata = { title: "Mã giảm giá" };

export default function AdminCouponsPage() {
  return (
    <AdminPage title="Mã giảm giá" description="Tạo mã giảm theo % hoặc số tiền, giới hạn thời gian, số lượt, đơn tối thiểu">
      <AdminCoupons />
    </AdminPage>
  );
}

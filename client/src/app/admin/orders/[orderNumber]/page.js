import AdminOrderDetail from "@/components/admin/AdminOrderDetail";

export const metadata = { title: "Chi tiết đơn hàng" };

// useParams trong AdminOrderDetail: layout admin đã bọc Suspense
export default function AdminOrderPage() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 md:px-8">
      <AdminOrderDetail />
    </div>
  );
}

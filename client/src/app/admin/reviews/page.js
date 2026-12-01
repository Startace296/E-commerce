import AdminPage from "@/components/admin/AdminPage";
import AdminReviews from "@/components/admin/AdminReviews";

export const metadata = { title: "Đánh giá" };

export default function AdminReviewsPage() {
  return (
    <AdminPage title="Đánh giá sản phẩm" description="Xem đánh giá của khách; ẩn đánh giá vi phạm (không hiện, không tính điểm)">
      <AdminReviews />
    </AdminPage>
  );
}

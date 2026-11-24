import AdminPage from "@/components/admin/AdminPage";
import ProductTable from "@/components/admin/ProductTable";

export const metadata = { title: "Sản phẩm" };

export default function AdminProductsPage() {
  return (
    <AdminPage title="Sản phẩm" description="Thêm, sửa, ẩn hoặc xóa sản phẩm và biến thể">
      <ProductTable />
    </AdminPage>
  );
}

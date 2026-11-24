import AdminPage from "@/components/admin/AdminPage";
import TaxonomyManager from "@/components/admin/TaxonomyManager";

export const metadata = { title: "Danh mục" };

export default function AdminCategoriesPage() {
  return (
    <AdminPage title="Danh mục" description="Chỉ xóa được danh mục không còn sản phẩm">
      <TaxonomyManager kind="category" />
    </AdminPage>
  );
}

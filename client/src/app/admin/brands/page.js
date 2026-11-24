import AdminPage from "@/components/admin/AdminPage";
import TaxonomyManager from "@/components/admin/TaxonomyManager";

export const metadata = { title: "Thương hiệu" };

export default function AdminBrandsPage() {
  return (
    <AdminPage title="Thương hiệu" description="Chỉ xóa được thương hiệu không còn sản phẩm">
      <TaxonomyManager kind="brand" />
    </AdminPage>
  );
}

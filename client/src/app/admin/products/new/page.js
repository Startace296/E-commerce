import AdminPage from "@/components/admin/AdminPage";
import ProductForm from "@/components/admin/ProductForm";

export const metadata = { title: "Thêm sản phẩm" };

export default function NewProductPage() {
  return (
    <AdminPage title="Thêm sản phẩm">
      <ProductForm />
    </AdminPage>
  );
}

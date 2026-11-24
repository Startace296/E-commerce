import { Suspense } from "react";
import AdminPage from "@/components/admin/AdminPage";
import ProductEditor from "@/components/admin/ProductEditor";

export const metadata = { title: "Sửa sản phẩm" };

// id chỉ biết lúc request -> useParams trong ProductEditor cần Suspense (cacheComponents)
export default function EditProductPage() {
  return (
    <AdminPage title="Sửa sản phẩm">
      <Suspense fallback={<p className="text-sm text-zinc-500">Đang tải sản phẩm...</p>}>
        <ProductEditor />
      </Suspense>
    </AdminPage>
  );
}

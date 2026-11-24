import { revalidateTag } from "next/cache";
import { isValidSecret, parseTags } from "@/lib/revalidate";

// POST /internal/revalidate  { tags: ["products", ...] }  header x-revalidate-secret
// Express gọi sau khi admin thêm / sửa / xóa sản phẩm, danh mục, thương hiệu để trang khách
// cập nhật ngay, thay vì đợi cache hết hạn (khoảng 1 phút, xem cacheLife "catalog").
//
// Không nằm dưới /api: /api/* được next.config.mjs chuyển tiếp sang Express.
export async function POST(request) {
  if (!process.env.REVALIDATE_SECRET) {
    return Response.json({ message: "Chưa cấu hình REVALIDATE_SECRET" }, { status: 503 });
  }
  if (!isValidSecret(request.headers.get("x-revalidate-secret"), process.env.REVALIDATE_SECRET)) {
    return Response.json({ message: "Sai khóa" }, { status: 401 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ message: "Body phải là JSON" }, { status: 400 });
  }
  const { tags, error } = parseTags(body);
  if (error) return Response.json({ message: error }, { status: 400 });

  // { expire: 0 }: không phục vụ dữ liệu cũ nữa, lượt xem tiếp theo lấy dữ liệu mới ngay
  // (giá / tồn kho phải đúng). Mặc định "max" của Next sẽ cho khách đầu tiên thấy dữ liệu cũ.
  for (const tag of tags) revalidateTag(tag, { expire: 0 });
  return Response.json({ revalidated: tags });
}

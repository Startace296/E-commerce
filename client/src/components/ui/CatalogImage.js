import Image from "next/image";
import { canTransform } from "@/lib/imageLoader";

// Ảnh sản phẩm / logo: next/image + loader Cloudinary (src/lib/imageLoader.js).
// - Có srcset theo `sizes`: điện thoại tải ảnh nhỏ, màn hình lớn tải ảnh lớn
// - Mặc định lazy load; ảnh quan trọng ở đầu trang thì truyền `priority`
// - URL loader không đổi cỡ được (blob:, URL lạ) -> hiện nguyên ảnh (unoptimized)
//
// Luôn truyền `sizes` khi dùng `fill`, nếu không trình duyệt coi ảnh rộng bằng màn hình.
export default function CatalogImage({ src, alt = "", ...props }) {
  if (!src) return null;
  return <Image src={src} alt={alt} unoptimized={!canTransform(src)} {...props} />;
}

// Loader cho next/image (khai báo ở next.config.mjs -> images.loaderFile).
//
// Thay vì để server Next.js tải ảnh gốc về rồi nén lại (tốn CPU server, tốn quota khi lên
// Vercel), ta để Cloudinary làm: chèn biến đổi vào URL ảnh.
//   https://res.cloudinary.com/demo/image/upload/v1/shop/a.jpg
//   -> https://res.cloudinary.com/demo/image/upload/c_limit,w_640,q_auto,f_auto/v1/shop/a.jpg
//   - w_640:   đúng bề rộng trình duyệt cần (next/image sinh srcset nhiều cỡ)
//   - c_limit: chỉ thu nhỏ, không phóng to ảnh nhỏ hơn
//   - q_auto:  Cloudinary tự chọn chất lượng nén vừa mắt
//   - f_auto:  trả WebP/AVIF nếu trình duyệt hỗ trợ
// Cloudinary lưu cache từng cỡ, lần sau phục vụ thẳng từ CDN.

const CLOUDINARY = /^https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\//;
// Ảnh giữ chỗ của dữ liệu seed: https://placehold.co/800x800/xxx/yyy/png?text=...
const PLACEHOLD = /^https:\/\/placehold\.co\/(\d+)x(\d+)(?=\/|\?|$)/;

// Loader biết đổi cỡ ảnh này không. Ảnh khác (blob: xem trước, URL lạ) -> CatalogImage
// đặt unoptimized để hiện nguyên ảnh.
export function canTransform(src) {
  return typeof src === "string" && (CLOUDINARY.test(src) || PLACEHOLD.test(src));
}

export function cloudinaryUrl(src, width) {
  const transform = `c_limit,w_${Math.round(width)},q_auto,f_auto`;
  return src.replace(CLOUDINARY, (prefix) => `${prefix}${transform}/`);
}

// placehold.co vẽ ảnh theo cỡ trong URL: đổi cỡ, giữ tỉ lệ
function placeholdUrl(src, width) {
  return src.replace(PLACEHOLD, (_, w, h) => {
    const W = Math.min(Math.round(width), Number(w));
    const H = Math.round((W * Number(h)) / Number(w));
    return `https://placehold.co/${W}x${H}`;
  });
}

// `quality` của next/image bị bỏ qua: q_auto của Cloudinary chọn tốt hơn một con số cố định
export default function imageLoader({ src, width }) {
  if (typeof src !== "string") return src;
  if (CLOUDINARY.test(src)) return cloudinaryUrl(src, width);
  if (PLACEHOLD.test(src)) return placeholdUrl(src, width);
  return src;
}

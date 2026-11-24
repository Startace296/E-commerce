/** @type {import('next').NextConfig} */
const API_URL = process.env.API_URL || "http://localhost:5000";

const nextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Thời gian cache dữ liệu sản phẩm ở trang khách (src/lib/catalog.server.js), tính bằng giây.
  // revalidate 60: sau 1 phút lần xem tiếp theo lấy dữ liệu mới (admin sửa giá, tồn kho...).
  cacheLife: {
    catalog: { stale: 30, revalidate: 60, expire: 600 },
  },
  // Ảnh do Cloudinary đổi cỡ / nén / chọn định dạng qua URL, không qua server Next.js
  // (xem src/lib/imageLoader.js và components/ui/CatalogImage.js)
  images: {
    loader: "custom",
    loaderFile: "./src/lib/imageLoader.js",
  },
  turbopack: {
    root: import.meta.dirname,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // Trình duyệt gọi /api/* -> Next.js chuyển tiếp sang Express, không lo CORS
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${API_URL}/api/:path*` }];
  },
};

export default nextConfig;

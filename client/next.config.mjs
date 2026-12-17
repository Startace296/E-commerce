import { securityHeaders } from "./security-headers.mjs";

/** @type {import('next').NextConfig} */
const API_URL = process.env.API_URL || "http://localhost:5000";

const nextConfig = {
  poweredByHeader: false,
  cacheComponents: true,
  partialPrefetching: true,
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
  async headers() {
    return [{ source: "/((?!api/).*)", headers: securityHeaders(process.env.NODE_ENV === "development") }];
  },
  // Trình duyệt gọi /api/* -> Next.js chuyển tiếp sang Express, không lo CORS
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${API_URL}/api/:path*` }];
  },
};

export default nextConfig;

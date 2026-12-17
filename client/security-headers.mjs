// Header bảo mật cho các trang Next.js (next.config.mjs dùng). Header của /api do Express đặt (helmet).
//
// script-src cần 'unsafe-inline': Next.js chèn script inline vào trang, và cách thay thế (nonce)
// buộc mọi trang phải render lại mỗi request, không dùng được với cacheComponents / PPR.
// CSP vẫn chặn script từ tên miền lạ, gửi dữ liệu ra ngoài, nhúng shop vào iframe, đổi <base>.

// Thêm nguồn ảnh mới (CDN khác...) thì thêm vào đây, nếu không trình duyệt sẽ chặn
const IMAGE_HOSTS = ["https://res.cloudinary.com", "https://placehold.co"];

export function contentSecurityPolicy(isDev) {
  const directives = {
    "default-src": ["'self'"],
    // Chế độ dev: React cần eval để báo lỗi chi tiết, hot reload dùng WebSocket
    "script-src": ["'self'", "'unsafe-inline'", ...(isDev ? ["'unsafe-eval'"] : [])],
    "style-src": ["'self'", "'unsafe-inline'"],
    // blob: ảnh xem trước khi upload
    "img-src": ["'self'", "data:", "blob:", ...IMAGE_HOSTS],
    "font-src": ["'self'"],
    "connect-src": ["'self'", ...(isDev ? ["ws:"] : [])],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
  };
  return Object.entries(directives)
    .map(([name, values]) => `${name} ${values.join(" ")}`)
    .join("; ");
}

export function securityHeaders(isDev) {
  return [
    { key: "Content-Security-Policy", value: contentSecurityPolicy(isDev) },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    // Không gửi đường dẫn đầy đủ (vd. token trong link email) sang trang khác
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
    // Trình duyệt chỉ áp dụng khi trang mở qua HTTPS
    ...(isDev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }]),
  ];
}

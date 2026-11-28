import 'dotenv/config';

const required = ['MONGO_URI', 'JWT_SECRET'];
for (const key of required) {
  if (!process.env[key]) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
}

if (process.env.NODE_ENV === 'production' && process.env.JWT_SECRET.length < 32) {
  throw new Error('JWT_SECRET must be at least 32 characters in production');
}

// "trust proxy" của Express: để req.ip là IP thật của người dùng (lấy từ X-Forwarded-For)
// thay vì IP của Next.js. Mặc định 'loopback': chỉ tin proxy chạy cùng máy (Next dev/start).
// Production sau nginx/load balancer: đặt số tầng proxy (vd. 2) hoặc dải IP của proxy.
function parseTrustProxy(value) {
  if (value === undefined || value === '') return 'loopback';
  if (value === 'true') return true;
  if (value === 'false') return false;
  if (/^\d+$/.test(value)) return Number(value);
  return value;
}

// Số giờ không âm; trống/sai định dạng -> giá trị mặc định (cho phép 0 để tắt)
export function parseHours(value, fallback) {
  if (value === undefined || value === '') return fallback;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 5000,
  mongoUri: process.env.MONGO_URI,
  jwtSecret: process.env.JWT_SECRET,
  accessTokenExpiresIn: process.env.ACCESS_TOKEN_EXPIRES_IN || '15m',
  refreshTokenDays: Number(process.env.REFRESH_TOKEN_DAYS) || 7,
  trustProxy: parseTrustProxy(process.env.TRUST_PROXY),
  // Không bắt buộc: thiếu thì API upload trả 503, các phần khác vẫn chạy
  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
    apiKey: process.env.CLOUDINARY_API_KEY || '',
    apiSecret: process.env.CLOUDINARY_API_SECRET || '',
    folder: process.env.CLOUDINARY_FOLDER || 'cosmetics-shop',
  },
  // Job dọn ảnh mồ côi trên Cloudinary (chỉ chạy khi đã cấu hình Cloudinary)
  imageCleanup: {
    intervalHours: parseHours(process.env.IMAGE_CLEANUP_INTERVAL_HOURS, 24), // 0 = tắt
    minAgeHours: parseHours(process.env.IMAGE_CLEANUP_MIN_AGE_HOURS, 24),
  },
  // Báo trang khách (Next.js) xóa cache khi admin sửa dữ liệu. Thiếu 1 trong 2 -> bỏ qua,
  // trang khách tự cập nhật khi cache hết hạn (khoảng 1 phút).
  // Transaction khi đặt / hủy đơn: "auto" = dùng nếu MongoDB hỗ trợ (replica set, Atlas),
  // "off" = luôn tắt (dùng cách tự hoàn kho khi lỗi, như MongoDB standalone)
  mongoTransactions: process.env.MONGO_TRANSACTIONS === 'off' ? 'off' : 'auto',
  // Tự hủy đơn "Chờ xác nhận" quá lâu (hoàn kho). 0 = tắt.
  orderAutoCancel: {
    afterHours: parseHours(process.env.ORDER_AUTO_CANCEL_HOURS, 72),
    intervalMinutes: parseHours(process.env.ORDER_AUTO_CANCEL_INTERVAL_MINUTES, 60),
  },
  // Email (SMTP). Thiếu SMTP_HOST -> không gửi, chỉ ghi log (đặt hàng vẫn thành công).
  mail: {
    host: process.env.SMTP_HOST || '',
    port: Number(process.env.SMTP_PORT) || 587,
    secure: process.env.SMTP_SECURE === 'true',
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.MAIL_FROM || 'Cosmetics Shop <no-reply@cosmetics-shop.local>',
  },
  // Địa chỉ trang web khách mở được (link trong email). Khác STOREFRONT_URL (địa chỉ nội bộ).
  publicSiteUrl: (process.env.PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/+$/, ''),
  storefront: {
    url: (process.env.STOREFRONT_URL || '').replace(/\/+$/, ''),
    revalidateSecret: process.env.REVALIDATE_SECRET || '',
  },
};

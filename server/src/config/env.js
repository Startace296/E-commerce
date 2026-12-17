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

// Địa chỉ web khách mở được (link trong email, MoMo chuyển khách quay về).
// Production mà quên đặt thì mọi link trỏ về localhost và không có lỗi nào báo -> dừng server ngay.
export function parsePublicSiteUrl(value, isProduction) {
  const url = (value || '').trim().replace(/\/+$/, '');
  if (!isProduction) return url || 'http://localhost:3000';
  const host = /^https?:\/\//i.test(url) && URL.canParse(url) ? new URL(url).hostname : '';
  if (!host || host === 'localhost' || host.endsWith('.localhost') || /^127\./.test(host) || ['0.0.0.0', '[::1]'].includes(host)) {
    throw new Error(
      `PUBLIC_SITE_URL phải là địa chỉ web khách mở được khi chạy production, vd. https://shop.com (đang là: "${value || ''}")`
    );
  }
  return url;
}

// Trợ lý AI: '' = tắt, 'ollama' = model chạy trên máy (miễn phí), 'mock' = trả lời mẫu (test, dev UI).
// Giá trị lạ -> dừng server ngay để không chạy nhầm cấu hình.
export const AI_PROVIDERS = ['ollama', 'mock'];
export function parseAiProvider(value) {
  const v = (value || '').trim().toLowerCase();
  if (v === '' || v === 'off') return '';
  if (!AI_PROVIDERS.includes(v)) {
    throw new Error(`AI_PROVIDER không hợp lệ: "${value}". Dùng: ${AI_PROVIDERS.join(', ')} hoặc để trống`);
  }
  return v;
}

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 5000,
  mongoUri: process.env.MONGO_URI,
  jwtSecret: process.env.JWT_SECRET,
  // Theo dõi lỗi (Sentry). Để trống: lỗi chỉ ghi vào log
  sentryDsn: process.env.SENTRY_DSN || '',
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
    // 10 phút: đủ nhanh để hủy đơn MoMo quá hạn thanh toán (mặc định 30 phút)
    intervalMinutes: parseHours(process.env.ORDER_AUTO_CANCEL_INTERVAL_MINUTES, 10),
  },
  // Email (SMTP). Thiếu SMTP_HOST -> không gửi (đặt hàng vẫn thành công), tắt quên mật khẩu và
  // không đòi xác thực email khi đăng ký.
  mail: {
    host: process.env.SMTP_HOST || '',
    port: Number(process.env.SMTP_PORT) || 587,
    secure: process.env.SMTP_SECURE === 'true',
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.MAIL_FROM || 'Cosmetics Shop <no-reply@cosmetics-shop.local>',
  },
  // Thanh toán MoMo. Thiếu 1 trong 3 khóa -> tắt, khách chỉ thấy COD.
  // Môi trường thử: endpoint https://test-payment.momo.vn và khóa test công khai của MoMo (xem .env.example).
  momo: {
    partnerCode: process.env.MOMO_PARTNER_CODE || '',
    accessKey: process.env.MOMO_ACCESS_KEY || '',
    secretKey: process.env.MOMO_SECRET_KEY || '',
    endpoint: (process.env.MOMO_ENDPOINT || 'https://test-payment.momo.vn').replace(/\/+$/, ''),
    // Địa chỉ MoMo gọi về báo kết quả (IPN). Phải truy cập được từ Internet; mặc định PUBLIC_SITE_URL.
    ipnUrl: process.env.MOMO_IPN_URL || '',
    // Quá số phút này chưa thanh toán thì đơn tự hủy, hoàn kho
    paymentTimeoutMinutes: parseHours(process.env.PAYMENT_TIMEOUT_MINUTES, 30) || 30,
  },
  // Địa chỉ trang web khách mở được (link trong email). Khác STOREFRONT_URL (địa chỉ nội bộ).
  // Trợ lý AI (chat tư vấn). Để trống AI_PROVIDER -> tắt, API chat trả 503, phần còn lại vẫn chạy.
  ai: {
    provider: parseAiProvider(process.env.AI_PROVIDER),
    ollama: {
      url: (process.env.OLLAMA_URL || 'http://localhost:11434').replace(/\/+$/, ''),
      model: process.env.OLLAMA_MODEL || 'qwen2.5:3b',
      // Ollama mặc định chỉ đọc 4096 token: không đủ cho system prompt + tool + lịch sử chat
      numCtx: Number(process.env.OLLAMA_NUM_CTX) || 8192,
      // Giữ model trong RAM/VRAM sau lần gọi cuối, tránh nạp lại mất 40-100 giây
      keepAlive: process.env.OLLAMA_KEEP_ALIVE || '30m',
    },
    // Thời gian tối đa cho 1 lần gọi model (tính cả lần đầu nạp model, có thể lâu)
    timeoutSeconds: parseHours(process.env.AI_TIMEOUT_SECONDS, 120) || 120,
    // Số câu hỏi xử lý cùng lúc. Model chạy máy (1 GPU) làm từng câu một; quá số này thì báo
    // "trợ lý đang bận" ngay (429) thay vì để khách chờ rồi hết giờ.
    maxConcurrent: Math.max(1, Math.floor(parseHours(process.env.AI_MAX_CONCURRENT, 2))) || 2,
  },
  publicSiteUrl: parsePublicSiteUrl(process.env.PUBLIC_SITE_URL, process.env.NODE_ENV === 'production'),
  storefront: {
    url: (process.env.STOREFRONT_URL || '').replace(/\/+$/, ''),
    revalidateSecret: process.env.REVALIDATE_SECRET || '',
  },
};

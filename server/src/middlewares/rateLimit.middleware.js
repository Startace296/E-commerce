import { rateLimit, ipKeyGenerator, MemoryStore } from 'express-rate-limit';

// LƯU Ý: MemoryStore lưu đếm trong RAM của 1 process. Khi chạy nhiều instance
// (cluster, nhiều container) cần chuyển sang store dùng chung như Redis (rate-limit-redis).
const stores = [];

const MIN = 60 * 1000;

function createLimiter({ windowMs, limit, message, keyGenerator, skipSuccessfulRequests = false }) {
  const store = new MemoryStore();
  stores.push(store);
  return rateLimit({
    windowMs,
    limit,
    store,
    keyGenerator,
    skipSuccessfulRequests,
    // Header chuẩn RateLimit-* + Retry-After để client biết bao lâu thì thử lại
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (req, res, next, options) => {
      res.status(options.statusCode).json({ message });
    },
  });
}

// IPv6: gom theo subnet /56 để kẻ tấn công không đổi IP trong cùng dải để lách giới hạn
const ipKey = (req) => ipKeyGenerator(req.ip || '');
const emailKey = (req) =>
  typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';

// Đăng nhập: chỉ đếm lần THẤT BẠI (đăng nhập đúng không bị tính).
// 1) Theo IP + email: 5 lần sai / 15 phút -> chặn dò mật khẩu 1 tài khoản từ 1 máy
export const loginLimiter = createLimiter({
  windowMs: 15 * MIN,
  limit: 5,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => `${ipKey(req)}|${emailKey(req)}`,
  message: 'Bạn đã nhập sai quá nhiều lần. Vui lòng thử lại sau 15 phút.',
});

// 2) Theo email (mọi IP): 20 lần sai / giờ -> chặn dò mật khẩu phân tán qua nhiều IP
//    (hoặc giả mạo header X-Forwarded-For). Ngưỡng cao hơn để kẻ xấu khó cố tình khóa
//    tài khoản của người khác.
export const loginEmailLimiter = createLimiter({
  windowMs: 60 * MIN,
  limit: 20,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => `email|${emailKey(req)}`,
  message: 'Tài khoản này đang bị tạm khóa đăng nhập do nhập sai nhiều lần. Vui lòng thử lại sau.',
});

// Đăng ký: 10 tài khoản / giờ / IP -> chống tạo tài khoản rác hàng loạt
export const registerLimiter = createLimiter({
  windowMs: 60 * MIN,
  limit: 10,
  keyGenerator: ipKey,
  message: 'Bạn đã tạo quá nhiều tài khoản. Vui lòng thử lại sau.',
});

// Quên mật khẩu: giới hạn theo IP và theo email nhận (tránh dội bom hộp thư người khác).
// Email không tồn tại cũng bị đếm y hệt -> không lộ email nào đã đăng ký.
export const forgotIpLimiter = createLimiter({
  windowMs: 60 * MIN,
  limit: 10,
  keyGenerator: ipKey,
  message: 'Bạn đã yêu cầu quá nhiều lần. Vui lòng thử lại sau.',
});
export const forgotEmailLimiter = createLimiter({
  windowMs: 60 * MIN,
  limit: 5,
  keyGenerator: (req) => `forgot|${emailKey(req)}`,
  message: 'Email này đã được yêu cầu đặt lại mật khẩu nhiều lần. Vui lòng kiểm tra hộp thư hoặc thử lại sau.',
});

// Gửi lại email xác thực: 5 lần / giờ / tài khoản. Đặt SAU protect.
export const resendVerifyLimiter = createLimiter({
  windowMs: 60 * MIN,
  limit: 5,
  keyGenerator: (req) => `verify|${req.user?._id}`,
  message: 'Bạn đã gửi lại email quá nhiều lần. Vui lòng kiểm tra hộp thư hoặc thử lại sau.',
});

// Dùng link trong email (đặt lại mật khẩu, xác thực): 20 lần / 15 phút / IP
export const emailTokenLimiter = createLimiter({
  windowMs: 15 * MIN,
  limit: 20,
  keyGenerator: ipKey,
  message: 'Quá nhiều yêu cầu. Vui lòng thử lại sau 15 phút.',
});

// Vừa đặt lại mật khẩu: xóa số lần nhập sai cũ, nếu không người quên mật khẩu (đã thử sai
// 5 lần) có mật khẩu mới vẫn phải chờ 15 phút.
export function clearLoginFailures(req, email) {
  loginLimiter.resetKey(`${ipKey(req)}|${email}`);
  loginEmailLimiter.resetKey(`email|${email}`);
}

// Refresh: 100 lần / 15 phút / IP. Người dùng thật chỉ refresh ~1 lần/15 phút/tab;
// ngưỡng rộng vì nhiều người có thể dùng chung IP (văn phòng, wifi công cộng).
export const refreshLimiter = createLimiter({
  windowMs: 15 * MIN,
  limit: 100,
  keyGenerator: ipKey,
  message: 'Quá nhiều yêu cầu. Vui lòng thử lại sau.',
});

// Đổi mật khẩu: 5 lần sai mật khẩu hiện tại / 15 phút / tài khoản.
// Chặn kẻ có phiên đăng nhập (vd. máy bị bỏ quên) dò mật khẩu cũ. Đặt SAU protect.
export const changePasswordLimiter = createLimiter({
  windowMs: 15 * MIN,
  limit: 5,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => `user|${req.user?._id}`,
  message: 'Bạn đã nhập sai mật khẩu quá nhiều lần. Vui lòng thử lại sau 15 phút.',
});

// Đặt hàng: 10 đơn / 10 phút / tài khoản (kể cả đơn lỗi) -> chống script tạo đơn rác giữ kho.
// Đặt SAU protect.
export const orderLimiter = createLimiter({
  windowMs: 10 * MIN,
  limit: 10,
  keyGenerator: (req) => `order|${req.user?._id}`,
  message: 'Bạn đặt hàng quá nhiều lần. Vui lòng thử lại sau ít phút.',
});

// Thử mã giảm giá: 20 lần / 10 phút / tài khoản -> chống dò mã
export const couponLimiter = createLimiter({
  windowMs: 10 * MIN,
  limit: 20,
  keyGenerator: (req) => `coupon|${req.user?._id}`,
  message: 'Bạn thử mã giảm giá quá nhiều lần. Vui lòng thử lại sau ít phút.',
});

// Viết đánh giá / upload ảnh đánh giá: 30 lần / giờ / tài khoản
export const reviewLimiter = createLimiter({
  windowMs: 60 * MIN,
  limit: 30,
  keyGenerator: (req) => `review|${req.user?._id}`,
  message: 'Bạn thao tác đánh giá quá nhiều lần. Vui lòng thử lại sau.',
});

// Chat với trợ lý AI: 20 tin / 10 phút, theo tài khoản (đã đăng nhập) hoặc IP (khách).
// Mỗi tin chiếm GPU vài giây; đặt SAU optionalAuth.
export const chatLimiter = createLimiter({
  windowMs: 10 * MIN,
  limit: 20,
  keyGenerator: (req) => `chat|${req.user ? `u:${req.user._id}` : ipKey(req)}`,
  message: 'Bạn hỏi trợ lý hơi nhiều rồi. Vui lòng thử lại sau ít phút.',
});

// Dùng trong test để mỗi test bắt đầu với bộ đếm sạch
export async function resetRateLimits() {
  await Promise.all(stores.map((s) => s.resetAll()));
}

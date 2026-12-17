import mongoose from 'mongoose';
import User from '../models/auth/User.js';
import AppError from '../utils/AppError.js';
import { verifyAccessToken } from '../utils/token.js';
import { ACCESS_COOKIE } from '../utils/authCookie.js';
import { isMailConfigured } from '../services/mail/mail.service.js';

// Lấy access token từ cookie httpOnly (trình duyệt). Header "Authorization: Bearer" chỉ là
// phương án dự phòng cho client không dùng cookie (Postman, app mobile...).
function getAccessToken(req) {
  const fromCookie = req.cookies?.[ACCESS_COOKIE];
  if (fromCookie) return fromCookie;
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  return scheme === 'Bearer' && token ? token : null;
}

// Yêu cầu đã đăng nhập: verify chữ ký + hạn của access token (JWT).
// Hết hạn -> 401, client tự gọi /auth/refresh rồi gửi lại request.
// Express 5 tự chuyển lỗi của async middleware sang errorHandler.
export async function protect(req, res, next) {
  const token = getAccessToken(req);
  if (!token) throw new AppError('Bạn chưa đăng nhập', 401);
  req.user = await userFromToken(token);
  next();
}

// Không bắt buộc đăng nhập (vd. chat với trợ lý AI): token hợp lệ -> req.user; không có token,
// token hết hạn / sai, tài khoản bị khóa -> coi như khách, không báo lỗi.
export async function optionalAuth(req, res, next) {
  const token = getAccessToken(req);
  if (token) {
    try {
      req.user = await userFromToken(token);
    } catch (err) {
      if (!(err instanceof AppError)) throw err; // lỗi DB...: không nuốt
    }
  }
  next();
}

async function userFromToken(token) {

  let payload;
  try {
    payload = verifyAccessToken(token);
  } catch (err) {
    const msg = err.name === 'TokenExpiredError' ? 'Phiên đăng nhập đã hết hạn' : 'Token không hợp lệ';
    throw new AppError(msg, 401);
  }

  if (!mongoose.isValidObjectId(payload.id)) throw new AppError('Token không hợp lệ', 401);

  const user = await User.findById(payload.id).select('+passwordChangedAt');
  if (!user) throw new AppError('Tài khoản không còn tồn tại', 401);

  // Mật khẩu đã đổi sau khi token được cấp -> token cũ (của thiết bị khác) hết hiệu lực ngay,
  // không phải chờ tới 15 phút. Refresh token của các thiết bị đó cũng đã bị thu hồi.
  if (user.changedPasswordAfter(payload.iat)) {
    throw new AppError('Mật khẩu đã được thay đổi, vui lòng đăng nhập lại', 401);
  }

  // Bị khóa: 401 (không phải 403) để client coi như hết phiên -> refresh thất bại (phiên đã bị
  // thu hồi lúc khóa) -> tự đăng xuất. 403 sẽ để giao diện kẹt ở trạng thái "đã đăng nhập".
  if (user.isLocked) throw new AppError('Tài khoản đã bị khóa', 401);

  return user;
}

// Dùng sau protect. Đặt hàng cần email thật vì xác nhận đơn gửi tới đó.
// Shop tắt SMTP thì không ai nhận được link xác thực -> không chặn.
export function requireVerifiedEmail(req, res, next) {
  if (req.user.emailVerified === false && isMailConfigured()) {
    return next(new AppError('Vui lòng xác thực email trước khi đặt hàng', 403));
  }
  next();
}

// Dùng sau protect
export function isAdmin(req, res, next) {
  if (req.user?.role !== 'admin') {
    return next(new AppError('Bạn không có quyền truy cập', 403));
  }
  next();
}

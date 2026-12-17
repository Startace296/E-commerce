import User from '../../models/auth/User.js';
import AppError from '../../utils/AppError.js';
import { isMailConfigured } from '../mail/mail.service.js';
import { discardEmailTokens, sendVerificationInBackground } from './emailToken.service.js';
import { createSession, revokeAllSessions } from './session.service.js';

// Nghiệp vụ xác thực. Không phụ thuộc Express (req/res):
// nhận dữ liệu đã validate, trả về { user, tokens } để controller đặt cookie.
// `meta` = { userAgent, ip } của thiết bị, lưu kèm phiên.

export function lockedError(user) {
  const reason = user.lockReason ? ` Lý do: ${user.lockReason}` : '';
  return new AppError(`Tài khoản đã bị khóa.${reason} Vui lòng liên hệ cửa hàng nếu cần hỗ trợ.`, 403);
}

export async function registerUser({ name, email, password }, meta = {}) {
  if (await User.exists({ email })) {
    throw new AppError('Email đã được sử dụng', 409, { email: 'Email đã được sử dụng' });
  }

  // Chưa bật SMTP thì không gửi được link -> không đòi xác thực
  const needsVerify = isMailConfigured();
  // Chỉ nhận các field cho phép -> không thể tự gán role: 'admin'
  const user = await User.create({ name, email, password, ...(needsVerify && { emailVerified: false }) });
  if (needsVerify) sendVerificationInBackground(user);
  const tokens = await createSession(user._id, meta);
  return { user, tokens };
}

export async function loginUser({ email, password }, meta = {}) {
  const user = await User.findOne({ email }).select('+password');
  // Cùng một thông báo cho cả 2 trường hợp để không lộ email nào đã đăng ký
  if (!user || !(await user.matchPassword(password))) {
    throw new AppError('Email hoặc mật khẩu không đúng', 401);
  }
  // Báo bị khóa SAU khi đúng mật khẩu: người lạ không dò được tài khoản nào đang bị khóa
  if (user.isLocked) throw lockedError(user);

  const tokens = await createSession(user._id, meta);
  return { user, tokens };
}

// Đổi mật khẩu: thu hồi MỌI phiên cũ rồi cấp phiên mới cho thiết bị đang dùng
export async function changeUserPassword(userId, { currentPassword, newPassword }, meta = {}) {
  const user = await User.findById(userId).select('+password');
  if (!user) throw new AppError('Tài khoản không còn tồn tại', 401);

  if (!(await user.matchPassword(currentPassword))) {
    const msg = 'Mật khẩu hiện tại không đúng';
    // 400 chứ không phải 401: 401 sẽ khiến client tưởng phiên hết hạn và tự refresh
    throw new AppError(msg, 400, { currentPassword: msg });
  }

  user.password = newPassword; // pre-save: hash + ghi passwordChangedAt
  await user.save();

  await revokeAllSessions(user._id, 'password_change');
  // Link "quên mật khẩu" còn nằm trong hộp thư không được đổi tiếp mật khẩu vừa đặt
  await discardEmailTokens(user._id, 'reset_password');
  const tokens = await createSession(user._id, meta);
  return { user, tokens };
}

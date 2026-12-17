import EmailToken from '../../models/auth/EmailToken.js';
import User from '../../models/auth/User.js';
import AppError from '../../utils/AppError.js';
import { generateEmailToken, hashToken } from '../../utils/token.js';
import { isMailConfigured } from '../mail/mail.service.js';
import { sendResetPasswordEmail, sendVerifyEmail } from '../mail/authMail.service.js';
import { revokeAllSessions } from './session.service.js';
import { reportError } from '../../utils/monitoring.js';

// Đặt lại mật khẩu và xác thực email bằng link dùng một lần.

const MINUTE_MS = 60 * 1000;
export const RESET_MINUTES = 30;
export const VERIFY_HOURS = 24;

const badLink = () => new AppError('Đường link không hợp lệ, đã hết hạn hoặc đã được dùng', 400);

function assertMailConfigured() {
  if (!isMailConfigured()) throw new AppError('Cửa hàng chưa bật gửi email, vui lòng liên hệ để được hỗ trợ', 503);
}

async function issueToken(user, type, ttlMs) {
  const token = generateEmailToken();
  await EmailToken.create({
    user: user._id,
    type,
    email: user.email,
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + ttlMs),
  });
  return token;
}

// Tìm và xóa trong một thao tác: 2 request cùng gửi một token thì chỉ 1 cái dùng được.
// Tự kiểm tra expiresAt vì MongoDB chỉ dọn token hết hạn khoảng mỗi phút một lần.
async function consumeToken(token, type) {
  const doc = await EmailToken.findOneAndDelete({
    tokenHash: hashToken(token),
    type,
    expiresAt: { $gt: new Date() },
  });
  const user = doc && (await User.findById(doc.user));
  if (!user || user.email !== doc.email || user.isLocked) throw badLink();
  return user;
}

export const discardEmailTokens = (userId, type) => EmailToken.deleteMany({ user: userId, ...(type && { type }) });

const logError = (err) => reportError(err, 'Tạo hoặc gửi link email thất bại', { area: 'email' });

async function sendReset(email) {
  const user = await User.findOne({ email });
  if (!user || user.isLocked) return;
  const token = await issueToken(user, 'reset_password', RESET_MINUTES * MINUTE_MS);
  await sendResetPasswordEmail(user, token, RESET_MINUTES);
}

/** Chạy nền, không chờ: nếu chờ, thời gian trả lời sẽ lộ email nào có tài khoản */
export function requestPasswordReset(email) {
  assertMailConfigured();
  sendReset(email).catch(logError);
}

export async function resetPasswordWithToken({ token, password }) {
  const user = await consumeToken(token, 'reset_password');
  user.password = password; // pre-save: hash + ghi passwordChangedAt
  user.emailVerified = true; // nhận được link nghĩa là đúng chủ email
  await user.save();
  await revokeAllSessions(user._id, 'password_change');
  await discardEmailTokens(user._id);
  return user;
}

async function sendVerification(user) {
  const token = await issueToken(user, 'verify_email', VERIFY_HOURS * 60 * MINUTE_MS);
  return sendVerifyEmail(user, token, VERIFY_HOURS);
}

/** Lúc đăng ký: gửi lỗi không làm hỏng việc đăng ký, khách bấm "Gửi lại" được */
export function sendVerificationInBackground(user) {
  sendVerification(user).catch(logError);
}

export async function verifyEmailWithToken(token) {
  const user = await consumeToken(token, 'verify_email');
  user.emailVerified = true;
  await user.save();
  await discardEmailTokens(user._id, 'verify_email');
  return user;
}

// newEmail: sửa địa chỉ nhập sai lúc đăng ký, chỉ khi email chưa được xác thực
export async function resendVerificationEmail(userId, newEmail) {
  assertMailConfigured();
  const user = await User.findById(userId);
  if (!user) throw new AppError('Tài khoản không còn tồn tại', 401);
  if (user.emailVerified !== false) throw new AppError('Email của bạn đã được xác thực', 409);

  if (newEmail && newEmail !== user.email) {
    if (await User.exists({ email: newEmail })) {
      throw new AppError('Email đã được sử dụng', 409, { email: 'Email đã được sử dụng' });
    }
    user.email = newEmail;
    await user.save();
    await discardEmailTokens(user._id); // link đã gửi tới địa chỉ cũ
  }

  const sent = await sendVerification(user);
  if (!sent.ok) throw new AppError('Chưa gửi được email, vui lòng thử lại sau ít phút', 502);
  return user;
}

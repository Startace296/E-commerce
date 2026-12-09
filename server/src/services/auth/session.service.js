import jwt from 'jsonwebtoken';
import RefreshToken from '../../models/auth/RefreshToken.js';
import User from '../../models/auth/User.js';
import AppError from '../../utils/AppError.js';
import { env } from '../../config/env.js';
import { generateRefreshToken, hashToken, signAccessToken } from '../../utils/token.js';

const DAY_MS = 24 * 60 * 60 * 1000;

// Khi 2 tab cùng refresh 1 token gần như cùng lúc, tab chậm hơn sẽ gửi token vừa bị
// xoay vòng. Trong khoảng ân hạn này coi đó là race hợp lệ, không phải bị đánh cắp.
export const REUSE_GRACE_MS = 10 * 1000;

const sessionExpired = () => new AppError('Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại', 401);

export const requestMeta = (req) => ({
  userAgent: String(req.get('user-agent') || '').slice(0, 300),
  ip: req.ip || '',
});

// Cấp cặp token mới: access (JWT) + refresh (lưu hash vào DB)
export async function createSession(userId, meta = {}) {
  const refreshToken = generateRefreshToken();
  const refreshExpiresAt = new Date(Date.now() + env.refreshTokenDays * DAY_MS);
  await RefreshToken.create({
    user: userId,
    tokenHash: hashToken(refreshToken),
    expiresAt: refreshExpiresAt,
    ...meta,
  });

  const accessToken = signAccessToken(userId);
  const accessExpiresAt = new Date(jwt.decode(accessToken).exp * 1000);

  return { accessToken, accessExpiresAt, refreshToken, refreshExpiresAt };
}

// Đổi refresh token cũ lấy cặp token mới (xoay vòng). Trả { user, tokens }.
export async function rotateSession(rawToken, meta = {}) {
  if (!rawToken) throw sessionExpired();
  const tokenHash = hashToken(rawToken);
  const now = new Date();

  // "Giành" token một cách nguyên tử: chỉ 1 request đánh dấu thu hồi được nó.
  // revokedReason phải ghi CÙNG LÚC với revokedAt: request song song tới ngay sau đó
  // cần biết đây là xoay vòng (được ân hạn) chứ không phải token bị đánh cắp.
  const claimed = await RefreshToken.findOneAndUpdate(
    { tokenHash, revokedAt: null, expiresAt: { $gt: now } },
    { revokedAt: now, revokedReason: 'rotated' },
    { returnDocument: 'before' }
  );

  if (claimed) {
    const user = await User.findById(claimed.user);
    if (!user || user.isLocked) throw sessionExpired();
    const tokens = await createSession(user._id, meta);
    await RefreshToken.updateOne({ _id: claimed._id }, { replacedByHash: hashToken(tokens.refreshToken) });
    return { user, tokens };
  }

  // Không giành được: token không tồn tại, đã hết hạn, hoặc đã bị thu hồi
  const existing = await RefreshToken.findOne({ tokenHash });
  if (!existing || existing.expiresAt <= now) throw sessionExpired();

  // Token bị thu hồi vì logout / đổi mật khẩu / reuse: chỉ từ chối.
  // KHÔNG coi là bị đánh cắp: sau khi đổi mật khẩu, các thiết bị khác của chính người dùng
  // sẽ tự gọi refresh bằng token cũ — nếu thu hồi tất cả thì phiên mới vừa cấp cũng mất.
  if (existing.revokedReason !== 'rotated') throw sessionExpired();

  // Token đã xoay vòng, dùng lại trong khoảng ân hạn -> 2 tab refresh cùng lúc
  if (now - existing.revokedAt <= REUSE_GRACE_MS) {
    const user = await User.findById(existing.user);
    if (!user || user.isLocked) throw sessionExpired();
    return { user, tokens: await createSession(user._id, meta) };
  }

  // Token đã xoay vòng lại được dùng lại sau ân hạn: chủ tài khoản đã có token mới,
  // nên người đang dùng token cũ nhiều khả năng là kẻ gian (token bị đánh cắp).
  // Thu hồi TẤT CẢ phiên của user để kẻ gian (và cả nạn nhân) phải đăng nhập lại.
  await revokeAllSessions(existing.user, 'reuse');
  throw sessionExpired();
}

export async function revokeSession(rawToken) {
  if (!rawToken) return;
  await RefreshToken.updateOne(
    { tokenHash: hashToken(rawToken), revokedAt: null },
    { revokedAt: new Date(), revokedReason: 'logout' }
  );
}

export async function revokeAllSessions(userId, reason = 'logout') {
  await RefreshToken.updateMany(
    { user: userId, revokedAt: null },
    { revokedAt: new Date(), revokedReason: reason }
  );
}

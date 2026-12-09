import { setAuthCookies, clearAuthCookies, REFRESH_COOKIE } from '../../utils/authCookie.js';
import { changeUserPassword, loginUser, registerUser } from '../../services/auth/auth.service.js';
import {
  requestMeta,
  revokeAllSessions,
  revokeSession,
  rotateSession,
} from '../../services/auth/session.service.js';

// Controller chỉ lo phần HTTP: đọc request, gọi service, đặt cookie, trả response.
// Dữ liệu vào đã được middleware validate() làm sạch (xem auth.routes.js).
// Token chỉ nằm trong cookie httpOnly, không bao giờ trả trong body.

// POST /api/auth/register
export async function register(req, res) {
  const { user, tokens } = await registerUser(req.body, requestMeta(req));
  setAuthCookies(res, tokens);
  res.status(201).json({ user: user.toJSON() });
}

// POST /api/auth/login
export async function login(req, res) {
  const { user, tokens } = await loginUser(req.body, requestMeta(req));
  setAuthCookies(res, tokens);
  res.json({ user: user.toJSON() });
}

// POST /api/auth/refresh — đổi refresh token lấy cặp token mới
export async function refresh(req, res) {
  try {
    const { user, tokens } = await rotateSession(req.cookies?.[REFRESH_COOKIE], requestMeta(req));
    setAuthCookies(res, tokens);
    res.json({ user: user.toJSON() });
  } catch (err) {
    // Refresh thất bại -> xóa cookie để proxy không cho vào trang bảo vệ nữa
    clearAuthCookies(res);
    throw err;
  }
}

// POST /api/auth/logout — không cần protect: access token hết hạn vẫn phải đăng xuất được
export async function logout(req, res) {
  await revokeSession(req.cookies?.[REFRESH_COOKIE]);
  clearAuthCookies(res);
  res.json({ message: 'Đã đăng xuất' });
}

// POST /api/auth/logout-all (protect) — đăng xuất khỏi mọi thiết bị
export async function logoutAll(req, res) {
  await revokeAllSessions(req.user._id);
  clearAuthCookies(res);
  res.json({ message: 'Đã đăng xuất khỏi tất cả thiết bị' });
}

// PATCH /api/auth/password (protect) — đổi mật khẩu
export async function changePassword(req, res) {
  const { user, tokens } = await changeUserPassword(req.user._id, req.body, requestMeta(req));
  setAuthCookies(res, tokens);
  res.json({ message: 'Đổi mật khẩu thành công', user: user.toJSON() });
}

// GET /api/auth/me (protect)
export function getMe(req, res) {
  res.json({ user: req.user.toJSON() });
}

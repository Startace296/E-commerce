import { env } from '../config/env.js';

// Tên cookie. REFRESH_COOKIE phải khớp với client/src/proxy.js
export const ACCESS_COOKIE = 'accessToken';
export const REFRESH_COOKIE = 'refreshToken';

// httpOnly: JavaScript trên trình duyệt không đọc được -> XSS không lấy được token
// sameSite=lax: không gửi kèm request POST từ site khác -> chống CSRF
// secure: chỉ gửi qua HTTPS khi production
// path=/: proxy.js của Next (chạy ở các trang như /profile) cần thấy refresh cookie
const baseOptions = () => ({
  httpOnly: true,
  secure: env.nodeEnv === 'production',
  sameSite: 'lax',
  path: '/',
});

export function setAuthCookies(res, { accessToken, accessExpiresAt, refreshToken, refreshExpiresAt }) {
  res.cookie(ACCESS_COOKIE, accessToken, { ...baseOptions(), expires: accessExpiresAt });
  res.cookie(REFRESH_COOKIE, refreshToken, { ...baseOptions(), expires: refreshExpiresAt });
}

export function clearAuthCookies(res) {
  res.clearCookie(ACCESS_COOKIE, baseOptions());
  res.clearCookie(REFRESH_COOKIE, baseOptions());
}

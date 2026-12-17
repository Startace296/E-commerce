import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

// Access token: JWT sống ngắn, verify bằng chữ ký, không cần hỏi DB

export function signAccessToken(userId) {
  return jwt.sign({ id: String(userId) }, env.jwtSecret, { expiresIn: env.accessTokenExpiresIn });
}

export function verifyAccessToken(token) {
  return jwt.verify(token, env.jwtSecret);
}

// Refresh token: chuỗi ngẫu nhiên (không phải JWT), DB chỉ lưu bản hash
// Lộ DB cũng không dùng được hash để refresh.

export function generateRefreshToken() {
  return crypto.randomBytes(48).toString('base64url');
}

// Token trong link email (đặt lại mật khẩu, xác thực email): cũng chỉ lưu hash
export function generateEmailToken() {
  return crypto.randomBytes(32).toString('base64url');
}

export function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

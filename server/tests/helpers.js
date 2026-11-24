import User from '../src/models/User.js';
import { signAccessToken } from '../src/utils/token.js';

export async function createUser(overrides = {}) {
  const user = await User.create({
    name: 'Nguyễn Văn A',
    email: `user${Date.now()}${Math.random().toString(36).slice(2, 6)}@test.com`,
    password: 'secret123',
    ...overrides,
  });
  return { user, token: signAccessToken(user._id) };
}

// Đọc 1 cookie trong header Set-Cookie của response
export function getCookie(res, name) {
  const raw = (res.headers['set-cookie'] || []).find((c) => c.startsWith(`${name}=`));
  if (!raw) return null;
  const [pair, ...attrs] = raw.split(';').map((s) => s.trim());
  const expires = attrs.find((a) => a.toLowerCase().startsWith('expires='));
  return {
    value: pair.slice(name.length + 1),
    attrs: attrs.map((a) => a.toLowerCase()),
    expires: expires ? new Date(expires.slice('expires='.length)) : null,
  };
}

import { describe, expect, it } from 'vitest';
import jwt from 'jsonwebtoken';
import User from '../src/models/auth/User.js';
import RefreshToken from '../src/models/auth/RefreshToken.js';
import { hashToken } from '../src/utils/token.js';
import { changeUserPassword, loginUser, registerUser } from '../src/services/auth/auth.service.js';
import { createUser } from './helpers.js';

// Test nghiệp vụ trực tiếp, không qua HTTP/Express
const meta = { userAgent: 'UnitTest/1.0', ip: '10.0.0.1' };
const input = { name: 'An', email: 'an@test.com', password: 'secret123' };

const expectTokens = (tokens, userId) => {
  expect(jwt.verify(tokens.accessToken, process.env.JWT_SECRET).id).toBe(String(userId));
  expect(tokens.accessExpiresAt).toBeInstanceOf(Date);
  expect(tokens.refreshToken).toEqual(expect.any(String));
  expect(tokens.refreshExpiresAt).toBeInstanceOf(Date);
};

describe('registerUser', () => {
  it('tạo user + phiên, lưu meta thiết bị', async () => {
    const { user, tokens } = await registerUser(input, meta);

    expect(user).toMatchObject({ name: 'An', email: 'an@test.com', role: 'user' });
    expectTokens(tokens, user._id);

    const session = await RefreshToken.findOne({ tokenHash: hashToken(tokens.refreshToken) });
    expect(session).toMatchObject({ userAgent: 'UnitTest/1.0', ip: '10.0.0.1' });
  });

  it('bỏ qua field không cho phép (role)', async () => {
    const { user } = await registerUser({ ...input, role: 'admin' });
    expect(user.role).toBe('user');
  });

  it('email trùng -> AppError 409, không tạo user', async () => {
    await registerUser(input);
    await expect(registerUser({ ...input, name: 'Khác' })).rejects.toMatchObject({
      statusCode: 409,
      errors: { email: expect.any(String) },
    });
    expect(await User.countDocuments()).toBe(1);
  });
});

describe('loginUser', () => {
  it('đúng mật khẩu -> user + phiên mới', async () => {
    const { user: created } = await createUser({ email: 'login@test.com', password: 'secret123' });
    const { user, tokens } = await loginUser({ email: 'login@test.com', password: 'secret123' }, meta);
    expect(String(user._id)).toBe(String(created._id));
    expectTokens(tokens, created._id);
  });

  it('sai mật khẩu / email không tồn tại -> cùng lỗi 401, không tạo phiên', async () => {
    await createUser({ email: 'login@test.com', password: 'secret123' });
    // await từng lời gọi: tạo 2 promise cùng lúc thì promise thứ 2 có thể reject
    // trước khi được await -> Vitest báo "Unhandled Rejection"
    const expected = { statusCode: 401, message: 'Email hoặc mật khẩu không đúng' };
    await expect(loginUser({ email: 'login@test.com', password: 'wrong' })).rejects.toMatchObject(expected);
    await expect(loginUser({ email: 'ghost@test.com', password: 'secret123' })).rejects.toMatchObject(expected);
    expect(await RefreshToken.countDocuments()).toBe(0);
  });
});

describe('changeUserPassword', () => {
  it('đổi mật khẩu, thu hồi phiên cũ (password_change), cấp phiên mới', async () => {
    const { user } = await registerUser(input);
    await loginUser({ email: input.email, password: input.password }); // phiên thứ 2

    const result = await changeUserPassword(
      user._id,
      { currentPassword: 'secret123', newPassword: 'newpass456' },
      meta
    );
    expectTokens(result.tokens, user._id);

    const saved = await User.findById(user._id).select('+password +passwordChangedAt');
    expect(await saved.matchPassword('newpass456')).toBe(true);
    expect(saved.passwordChangedAt).toBeInstanceOf(Date);

    expect(await RefreshToken.countDocuments({ revokedReason: 'password_change' })).toBe(2);
    const active = await RefreshToken.find({ revokedAt: null });
    expect(active).toHaveLength(1);
    expect(active[0].tokenHash).toBe(hashToken(result.tokens.refreshToken));
  });

  it('sai mật khẩu hiện tại -> 400 kèm lỗi field, không đổi gì', async () => {
    const { user } = await registerUser(input);
    await expect(
      changeUserPassword(user._id, { currentPassword: 'wrong', newPassword: 'newpass456' })
    ).rejects.toMatchObject({ statusCode: 400, errors: { currentPassword: expect.any(String) } });

    const saved = await User.findById(user._id).select('+password');
    expect(await saved.matchPassword('secret123')).toBe(true);
    expect(await RefreshToken.countDocuments({ revokedAt: null })).toBe(1);
  });

  it('user không tồn tại -> 401', async () => {
    const { user } = await registerUser(input);
    await User.deleteOne({ _id: user._id });
    await expect(
      changeUserPassword(user._id, { currentPassword: 'secret123', newPassword: 'newpass456' })
    ).rejects.toMatchObject({ statusCode: 401 });
  });
});

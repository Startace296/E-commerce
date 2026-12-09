import { describe, expect, it } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../src/app.js';
import User from '../src/models/auth/User.js';
import RefreshToken from '../src/models/auth/RefreshToken.js';
import { createUser, getCookie } from './helpers.js';

const creds = { email: 'pw@test.com', password: 'oldpass123' };
const NEW_PW = 'newpass456';

async function login(password = creds.password) {
  const res = await request(app).post('/api/auth/login').send({ email: creds.email, password });
  return {
    status: res.status,
    access: getCookie(res, 'accessToken')?.value,
    refresh: getCookie(res, 'refreshToken')?.value,
  };
}

const changePassword = (access, body) =>
  request(app).patch('/api/auth/password').set('Cookie', `accessToken=${access}`).send(body);

describe('PATCH /api/auth/password', () => {
  it('đổi thành công: mật khẩu mới dùng được, mật khẩu cũ thì không', async () => {
    await createUser(creds);
    const { access } = await login();

    const res = await changePassword(access, { currentPassword: creds.password, newPassword: NEW_PW });
    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe(creds.email);
    expect(res.body.user.password).toBeUndefined();
    expect(res.body.user.passwordChangedAt).toBeUndefined();

    expect((await login(creds.password)).status).toBe(401);
    expect((await login(NEW_PW)).status).toBe(200);
  });

  it('thiết bị hiện tại nhận phiên mới và vẫn đăng nhập', async () => {
    await createUser(creds);
    const { access, refresh } = await login();

    const res = await changePassword(access, { currentPassword: creds.password, newPassword: NEW_PW });
    const newAccess = getCookie(res, 'accessToken').value;
    const newRefresh = getCookie(res, 'refreshToken').value;
    expect(newRefresh).not.toBe(refresh);

    await request(app).get('/api/auth/me').set('Cookie', `accessToken=${newAccess}`).expect(200);
    await request(app).post('/api/auth/refresh').set('Cookie', `refreshToken=${newRefresh}`).expect(200);
  });

  it('thu hồi refresh token của MỌI thiết bị khác', async () => {
    await createUser(creds);
    const me = await login();
    const otherDevice = await login();

    await changePassword(me.access, { currentPassword: creds.password, newPassword: NEW_PW }).expect(200);

    await request(app).post('/api/auth/refresh').set('Cookie', `refreshToken=${otherDevice.refresh}`).expect(401);
    await request(app).post('/api/auth/refresh').set('Cookie', `refreshToken=${me.refresh}`).expect(401);
    expect(await RefreshToken.countDocuments({ revokedAt: null })).toBe(1); // chỉ phiên mới
  });

  it('thiết bị khác tự refresh bằng token cũ KHÔNG làm mất phiên mới của thiết bị vừa đổi', async () => {
    await createUser(creds);
    const me = await login();
    const otherDevice = await login();

    const res = await changePassword(me.access, { currentPassword: creds.password, newPassword: NEW_PW });
    const myNewRefresh = getCookie(res, 'refreshToken').value;

    // Điện thoại của chính người dùng tự refresh (chưa biết mật khẩu đã đổi)
    await request(app).post('/api/auth/refresh').set('Cookie', `refreshToken=${otherDevice.refresh}`).expect(401);

    // Máy vừa đổi mật khẩu vẫn còn đăng nhập
    await request(app).post('/api/auth/refresh').set('Cookie', `refreshToken=${myNewRefresh}`).expect(200);
  });

  it('access token cũ (cấp trước khi đổi) bị từ chối NGAY, không chờ 15 phút', async () => {
    const { user } = await createUser(creds);
    const { access } = await login();
    // Access token của thiết bị khác, cấp từ 1 phút trước
    const oldAccess = jwt.sign(
      { id: String(user._id), iat: Math.floor(Date.now() / 1000) - 60 },
      process.env.JWT_SECRET,
      { expiresIn: '15m' }
    );
    await request(app).get('/api/auth/me').set('Cookie', `accessToken=${oldAccess}`).expect(200);

    await changePassword(access, { currentPassword: creds.password, newPassword: NEW_PW }).expect(200);

    const res = await request(app).get('/api/auth/me').set('Cookie', `accessToken=${oldAccess}`);
    expect(res.status).toBe(401);
    expect(res.body.message).toMatch(/Mật khẩu đã được thay đổi/);
  });

  it('sai mật khẩu hiện tại -> 400 (không phải 401), không đổi gì, phiên vẫn còn', async () => {
    await createUser(creds);
    const { access, refresh } = await login();

    const res = await changePassword(access, { currentPassword: 'sai-mat-khau', newPassword: NEW_PW });
    expect(res.status).toBe(400);
    expect(res.body.errors.currentPassword).toBe('Mật khẩu hiện tại không đúng');

    expect((await login(creds.password)).status).toBe(200);
    await request(app).post('/api/auth/refresh').set('Cookie', `refreshToken=${refresh}`).expect(200);
  });

  it.each([
    ['thiếu cả 2', {}, ['currentPassword', 'newPassword']],
    ['mật khẩu mới quá ngắn', { currentPassword: 'oldpass123', newPassword: '123' }, ['newPassword']],
    ['mật khẩu mới trùng mật khẩu cũ', { currentPassword: 'oldpass123', newPassword: 'oldpass123' }, ['newPassword']],
    ['kiểu dữ liệu sai', { currentPassword: { $ne: null }, newPassword: NEW_PW }, ['currentPassword']],
  ])('400 khi %s', async (_label, body, fields) => {
    await createUser(creds);
    const { access } = await login();
    const res = await changePassword(access, body);
    expect(res.status).toBe(400);
    expect(Object.keys(res.body.errors).sort()).toEqual(fields);
  });

  it('401 khi chưa đăng nhập', async () => {
    await request(app).patch('/api/auth/password').send({ currentPassword: 'a', newPassword: NEW_PW }).expect(401);
  });

  it('đăng ký mới không ghi passwordChangedAt', async () => {
    const { user } = await createUser(creds);
    const doc = await User.findById(user._id).select('+passwordChangedAt');
    expect(doc.passwordChangedAt).toBeUndefined();
    expect(doc.changedPasswordAfter(Math.floor(Date.now() / 1000) - 3600)).toBe(false);
  });
});

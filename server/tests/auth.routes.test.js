import { describe, expect, it } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../src/app.js';
import User from '../src/models/auth/User.js';
import RefreshToken from '../src/models/auth/RefreshToken.js';
import { hashToken } from '../src/utils/token.js';
import { createUser, getCookie } from './helpers.js';

const valid = { name: 'Nguyễn Văn A', email: 'a@test.com', password: 'secret123' };
const MIN = 60 * 1000;
const DAY = 24 * 60 * MIN;

describe('POST /api/auth/register', () => {
  it('tạo user, set 2 cookie httpOnly, body không có token/password', async () => {
    const res = await request(app).post('/api/auth/register').send(valid);

    expect(res.status).toBe(201);
    expect(res.body).toEqual({ user: expect.any(Object) });
    expect(res.body.user).toMatchObject({ name: valid.name, email: valid.email, role: 'user' });
    expect(res.body.user.password).toBeUndefined();

    for (const name of ['accessToken', 'refreshToken']) {
      const c = getCookie(res, name);
      expect(c, name).not.toBeNull();
      expect(c.attrs).toEqual(expect.arrayContaining(['httponly', 'path=/', 'samesite=lax']));
      expect(c.attrs).not.toContain('secure'); // chỉ bật ở production
    }
  });

  it('access token là JWT sống 15 phút, cookie hết hạn cùng lúc', async () => {
    const res = await request(app).post('/api/auth/register').send(valid);
    const access = getCookie(res, 'accessToken');
    const payload = jwt.verify(access.value, process.env.JWT_SECRET);

    expect(payload.id).toBe(res.body.user._id);
    expect((payload.exp - payload.iat) * 1000).toBe(15 * MIN);
    expect(Math.floor(access.expires.getTime() / 1000)).toBe(payload.exp);
  });

  it('refresh token là chuỗi ngẫu nhiên sống 7 ngày, DB chỉ lưu hash', async () => {
    const res = await request(app).post('/api/auth/register').send(valid);
    const refresh = getCookie(res, 'refreshToken');

    expect(refresh.value.split('.')).toHaveLength(1); // không phải JWT
    expect(Math.abs(refresh.expires.getTime() - (Date.now() + 7 * DAY))).toBeLessThan(MIN);

    const docs = await RefreshToken.find();
    expect(docs).toHaveLength(1);
    expect(docs[0].tokenHash).toBe(hashToken(refresh.value));
    expect(docs[0].tokenHash).not.toBe(refresh.value);
    expect(String(docs[0].user)).toBe(res.body.user._id);
  });

  it('chuẩn hóa email (trim + lowercase)', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...valid, email: '  A@Test.COM ' });
    expect(res.status).toBe(201);
    expect(res.body.user.email).toBe('a@test.com');
  });

  it('không cho tự đăng ký làm admin', async () => {
    const res = await request(app).post('/api/auth/register').send({ ...valid, role: 'admin' });
    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe('user');
  });

  it('400 + lỗi từng field khi thiếu dữ liệu, không set cookie', async () => {
    const res = await request(app).post('/api/auth/register').send({});
    expect(res.status).toBe(400);
    expect(res.body.errors).toEqual({
      name: expect.any(String),
      email: expect.any(String),
      password: expect.any(String),
    });
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  it('400 khi email sai định dạng hoặc mật khẩu ngắn', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'A', email: 'not-an-email', password: '123' });
    expect(res.status).toBe(400);
    expect(Object.keys(res.body.errors).sort()).toEqual(['email', 'password']);
  });

  it('400 khi field không phải string (chống NoSQL injection)', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'A', email: { $gt: '' }, password: 'secret123' });
    expect(res.status).toBe(400);
    expect(res.body.errors.email).toBeDefined();
  });

  it('409 khi email đã tồn tại (không phân biệt hoa thường)', async () => {
    await request(app).post('/api/auth/register').send(valid);
    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...valid, email: 'A@TEST.com' });
    expect(res.status).toBe(409);
    expect(res.body.errors.email).toBeDefined();
    expect(await User.countDocuments()).toBe(1);
  });

  it('400 khi body JSON lỗi cú pháp', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .set('Content-Type', 'application/json')
      .send('{"name": ');
    expect(res.status).toBe(400);
  });
});

describe('POST /api/auth/login', () => {
  it('đăng nhập đúng -> 200 + user + 2 cookie, mỗi lần đăng nhập là 1 phiên', async () => {
    await createUser({ email: 'login@test.com', password: 'secret123' });
    const login = () =>
      request(app).post('/api/auth/login').send({ email: 'LOGIN@test.com', password: 'secret123' });

    const res = await login();
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ user: expect.objectContaining({ email: 'login@test.com' }) });
    expect(res.body.user.password).toBeUndefined();
    expect(getCookie(res, 'accessToken')).not.toBeNull();
    expect(getCookie(res, 'refreshToken')).not.toBeNull();

    await login(); // đăng nhập trên thiết bị thứ 2
    expect(await RefreshToken.countDocuments()).toBe(2);
  });

  it('lưu user-agent của phiên', async () => {
    await createUser({ email: 'ua@test.com' });
    await request(app)
      .post('/api/auth/login')
      .set('User-Agent', 'TestBrowser/1.0')
      .send({ email: 'ua@test.com', password: 'secret123' });
    expect((await RefreshToken.findOne()).userAgent).toBe('TestBrowser/1.0');
  });

  it('sai mật khẩu và email không tồn tại trả cùng 1 thông báo 401, không set cookie', async () => {
    await createUser({ email: 'login@test.com', password: 'secret123' });
    const wrongPw = await request(app)
      .post('/api/auth/login')
      .send({ email: 'login@test.com', password: 'wrong123' });
    const noUser = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nobody@test.com', password: 'secret123' });

    expect(wrongPw.status).toBe(401);
    expect(noUser.status).toBe(401);
    expect(wrongPw.body.message).toBe(noUser.body.message);
    expect(wrongPw.headers['set-cookie']).toBeUndefined();
    expect(await RefreshToken.countDocuments()).toBe(0);
  });

  it('400 khi thiếu email/mật khẩu', async () => {
    const res = await request(app).post('/api/auth/login').send({});
    expect(res.status).toBe(400);
    expect(Object.keys(res.body.errors).sort()).toEqual(['email', 'password']);
  });

  it('400 khi gửi object thay vì string (chống NoSQL injection)', async () => {
    await createUser({ email: 'login@test.com' });
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: { $ne: null }, password: { $ne: null } });
    expect(res.status).toBe(400);
  });
});

describe('GET /api/auth/me', () => {
  it('trả user hiện tại khi có access cookie hợp lệ', async () => {
    const { user, token } = await createUser({ name: 'Me' });
    const res = await request(app).get('/api/auth/me').set('Cookie', `accessToken=${token}`);

    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ _id: String(user._id), name: 'Me', role: 'user' });
    expect(res.body.user.password).toBeUndefined();
  });

  it('401 khi không có cookie', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
  });

  it('refresh token KHÔNG dùng thay access token được', async () => {
    const reg = await request(app).post('/api/auth/register').send(valid);
    const refresh = getCookie(reg, 'refreshToken').value;
    const res = await request(app).get('/api/auth/me').set('Cookie', `accessToken=${refresh}`);
    expect(res.status).toBe(401);
  });
});

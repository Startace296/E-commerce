import { describe, expect, it } from 'vitest';
import express from 'express';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { protect, isAdmin } from '../src/middlewares/auth.middleware.js';
import { errorHandler } from '../src/middlewares/error.middleware.js';
import User from '../src/models/auth/User.js';
import { createUser } from './helpers.js';

// App nhỏ chỉ để test middleware độc lập với route thật
const app = express();
app.use(cookieParser());
app.get('/private', protect, (req, res) => res.json({ id: String(req.user._id) }));
app.get('/admin', protect, isAdmin, (req, res) => res.json({ ok: true }));
app.use(errorHandler);

const secret = process.env.JWT_SECRET;

describe('protect (cookie)', () => {
  it('cho qua và gắn req.user khi cookie hợp lệ', async () => {
    const { user, token } = await createUser();
    const res = await request(app).get('/private').set('Cookie', `accessToken=${token}`);
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(String(user._id));
  });

  it('401 khi cookie chứa token rác', async () => {
    const res = await request(app).get('/private').set('Cookie', 'accessToken=not.a.jwt');
    expect(res.status).toBe(401);
  });

  it('cookie được ưu tiên hơn header Bearer', async () => {
    const { user: cookieUser, token: cookieToken } = await createUser();
    const { token: headerToken } = await createUser();
    const res = await request(app)
      .get('/private')
      .set('Cookie', `accessToken=${cookieToken}`)
      .set('Authorization', `Bearer ${headerToken}`);
    expect(res.body.id).toBe(String(cookieUser._id));
  });
});

describe('protect (Bearer dự phòng + các trường hợp token lỗi)', () => {
  it('cho qua và gắn req.user khi Bearer token hợp lệ', async () => {
    const { user, token } = await createUser();
    const res = await request(app).get('/private').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(String(user._id));
  });

  it.each([
    ['không có header', undefined],
    ['sai scheme', 'Basic abc'],
    ['Bearer rỗng', 'Bearer '],
    ['token rác', 'Bearer not.a.jwt'],
  ])('401 khi %s', async (_label, header) => {
    const req = request(app).get('/private');
    if (header !== undefined) req.set('Authorization', header);
    const res = await req;
    expect(res.status).toBe(401);
    expect(res.body.message).toEqual(expect.any(String));
  });

  it('401 khi token ký bằng secret khác', async () => {
    const { user } = await createUser();
    const forged = jwt.sign({ id: String(user._id) }, 'another_secret');
    const res = await request(app).get('/private').set('Authorization', `Bearer ${forged}`);
    expect(res.status).toBe(401);
  });

  it('401 với thông báo hết hạn khi token đã hết hạn', async () => {
    const { user } = await createUser();
    const expired = jwt.sign({ id: String(user._id), exp: Math.floor(Date.now() / 1000) - 10 }, secret);
    const res = await request(app).get('/private').set('Authorization', `Bearer ${expired}`);
    expect(res.status).toBe(401);
    expect(res.body.message).toMatch(/hết hạn/);
  });

  it('401 khi user trong token đã bị xóa', async () => {
    const { user, token } = await createUser();
    await User.deleteOne({ _id: user._id });
    const res = await request(app).get('/private').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(401);
  });

  it('401 khi id trong token không phải ObjectId', async () => {
    const bad = jwt.sign({ id: 'abc' }, secret);
    const res = await request(app).get('/private').set('Authorization', `Bearer ${bad}`);
    expect(res.status).toBe(401);
  });

  it('401 khi id hợp lệ nhưng không tồn tại', async () => {
    const ghost = jwt.sign({ id: new mongoose.Types.ObjectId().toString() }, secret);
    const res = await request(app).get('/private').set('Authorization', `Bearer ${ghost}`);
    expect(res.status).toBe(401);
  });
});

describe('isAdmin', () => {
  it('403 với user thường', async () => {
    const { token } = await createUser({ role: 'user' });
    const res = await request(app).get('/admin').set('Cookie', `accessToken=${token}`);
    expect(res.status).toBe(403);
  });

  it('200 với admin', async () => {
    const { token } = await createUser({ role: 'admin' });
    const res = await request(app).get('/admin').set('Cookie', `accessToken=${token}`);
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
  });

  it('401 (không phải 403) khi chưa đăng nhập', async () => {
    const res = await request(app).get('/admin');
    expect(res.status).toBe(401);
  });
});

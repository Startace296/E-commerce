import { describe, expect, it } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../src/app.js';
import User from '../src/models/auth/User.js';
import RefreshToken from '../src/models/auth/RefreshToken.js';
import { hashToken } from '../src/utils/token.js';
import { REUSE_GRACE_MS } from '../src/services/auth/session.service.js';
import { createUser, getCookie } from './helpers.js';

const creds = { email: 'session@test.com', password: 'secret123' };

// Đăng nhập, trả về cookie dạng giá trị thô để chủ động gửi lại
async function login() {
  const res = await request(app).post('/api/auth/login').send(creds);
  expect(res.status).toBe(200);
  return {
    access: getCookie(res, 'accessToken').value,
    refresh: getCookie(res, 'refreshToken').value,
  };
}

const callRefresh = (refreshToken) => {
  const req = request(app).post('/api/auth/refresh');
  return refreshToken ? req.set('Cookie', `refreshToken=${refreshToken}`) : req;
};

const expectCookiesCleared = (res) => {
  expect(getCookie(res, 'accessToken')?.value).toBe('');
  expect(getCookie(res, 'refreshToken')?.value).toBe('');
};

// Lùi thời điểm thu hồi về quá khứ để vượt khỏi khoảng ân hạn
const ageRevocation = (token) =>
  RefreshToken.updateOne(
    { tokenHash: hashToken(token) },
    { revokedAt: new Date(Date.now() - REUSE_GRACE_MS - 1000) }
  );

describe('POST /api/auth/refresh', () => {
  it('đổi refresh token lấy cặp token mới (xoay vòng)', async () => {
    const { user } = await createUser(creds);
    const old = await login();

    const res = await callRefresh(old.refresh);
    expect(res.status).toBe(200);
    expect(res.body.user._id).toBe(String(user._id));

    const newRefresh = getCookie(res, 'refreshToken').value;
    const newAccess = getCookie(res, 'accessToken').value;
    expect(newRefresh).not.toBe(old.refresh);
    expect(jwt.verify(newAccess, process.env.JWT_SECRET).id).toBe(String(user._id));

    // Token cũ bị thu hồi và trỏ tới token mới
    const oldDoc = await RefreshToken.findOne({ tokenHash: hashToken(old.refresh) });
    expect(oldDoc.revokedAt).toBeInstanceOf(Date);
    expect(oldDoc.replacedByHash).toBe(hashToken(newRefresh));

    // Access token mới dùng được
    await request(app).get('/api/auth/me').set('Cookie', `accessToken=${newAccess}`).expect(200);
  });

  it('refresh liên tiếp nhiều lần đều được (mỗi lần dùng token mới nhất)', async () => {
    await createUser(creds);
    let { refresh } = await login();
    for (let i = 0; i < 3; i++) {
      const res = await callRefresh(refresh);
      expect(res.status).toBe(200);
      refresh = getCookie(res, 'refreshToken').value;
    }
    expect(await RefreshToken.countDocuments({ revokedAt: null })).toBe(1);
  });

  it('401 + xóa cookie khi không có refresh token', async () => {
    const res = await callRefresh();
    expect(res.status).toBe(401);
    expectCookiesCleared(res);
  });

  it('401 + xóa cookie khi refresh token không tồn tại', async () => {
    const res = await callRefresh('khong-ton-tai');
    expect(res.status).toBe(401);
    expectCookiesCleared(res);
  });

  it('401 khi refresh token đã hết hạn', async () => {
    await createUser(creds);
    const { refresh } = await login();
    await RefreshToken.updateOne({ tokenHash: hashToken(refresh) }, { expiresAt: new Date(Date.now() - 1000) });

    const res = await callRefresh(refresh);
    expect(res.status).toBe(401);
    expectCookiesCleared(res);
  });

  it('401 khi user đã bị xóa', async () => {
    const { user } = await createUser(creds);
    const { refresh } = await login();
    await User.deleteOne({ _id: user._id });
    expect((await callRefresh(refresh)).status).toBe(401);
  });

  it('access token KHÔNG dùng thay refresh token được', async () => {
    await createUser(creds);
    const { access } = await login();
    expect((await callRefresh(access)).status).toBe(401);
  });

  describe('phát hiện refresh token bị đánh cắp (dùng lại token đã xoay vòng)', () => {
    it('dùng lại token cũ sau khoảng ân hạn -> 401 và thu hồi MỌI phiên của user', async () => {
      await createUser(creds);
      const deviceA = await login();
      const deviceB = await login(); // thiết bị khác, không liên quan

      // Chủ tài khoản refresh bình thường
      const rotated = await callRefresh(deviceA.refresh);
      const currentA = getCookie(rotated, 'refreshToken').value;
      await ageRevocation(deviceA.refresh);

      // Kẻ gian dùng lại token cũ đã đánh cắp
      const attack = await callRefresh(deviceA.refresh);
      expect(attack.status).toBe(401);
      expectCookiesCleared(attack);

      // Toàn bộ phiên bị thu hồi: cả token mới của chủ lẫn thiết bị B
      expect(await RefreshToken.countDocuments({ revokedAt: null })).toBe(0);
      expect(await RefreshToken.countDocuments({ revokedReason: 'reuse' })).toBe(2);
      expect((await callRefresh(currentA)).status).toBe(401);
      expect((await callRefresh(deviceB.refresh)).status).toBe(401);
    });

    it('trong khoảng ân hạn (2 tab refresh cùng lúc) -> vẫn cấp phiên mới, không thu hồi', async () => {
      await createUser(creds);
      const { refresh } = await login();

      const first = await callRefresh(refresh);
      const second = await callRefresh(refresh); // tab thứ 2 gửi token vừa bị xoay vòng

      expect(first.status).toBe(200);
      expect(second.status).toBe(200);
      const t1 = getCookie(first, 'refreshToken').value;
      const t2 = getCookie(second, 'refreshToken').value;
      expect(t1).not.toBe(t2);
      expect((await callRefresh(t1)).status).toBe(200);
      expect((await callRefresh(t2)).status).toBe(200);
    });

    it('2 request refresh song song chỉ 1 request "giành" được token gốc', async () => {
      await createUser(creds);
      const { refresh } = await login();

      const results = await Promise.all([callRefresh(refresh), callRefresh(refresh)]);
      expect(results.map((r) => r.status)).toEqual([200, 200]);

      const original = await RefreshToken.findOne({ tokenHash: hashToken(refresh) });
      expect(original.revokedAt).toBeInstanceOf(Date);
      expect(original.revokedReason).toBe('rotated');
      // Không bị nhầm là token bị đánh cắp
      expect(await RefreshToken.countDocuments({ revokedReason: 'reuse' })).toBe(0);
      expect(await RefreshToken.countDocuments({ revokedAt: null })).toBe(2);
    });

    it('nhiều request song song (5) vẫn không kích hoạt thu hồi toàn bộ', async () => {
      await createUser(creds);
      const { refresh } = await login();
      const results = await Promise.all(Array.from({ length: 5 }, () => callRefresh(refresh)));
      expect(results.every((r) => r.status === 200)).toBe(true);
      expect(await RefreshToken.countDocuments({ revokedReason: 'reuse' })).toBe(0);
    });

    it('token bị thu hồi do logout (không phải xoay vòng) -> không có ân hạn', async () => {
      await createUser(creds);
      const { refresh } = await login();
      await request(app).post('/api/auth/logout').set('Cookie', `refreshToken=${refresh}`).expect(200);
      expect((await callRefresh(refresh)).status).toBe(401);
    });

    it('dùng lại token đã logout -> chỉ 401, KHÔNG thu hồi phiên khác', async () => {
      await createUser(creds);
      const a = await login();
      const b = await login();
      await request(app).post('/api/auth/logout').set('Cookie', `refreshToken=${a.refresh}`).expect(200);

      expect((await callRefresh(a.refresh)).status).toBe(401);
      expect(await RefreshToken.countDocuments({ revokedReason: 'reuse' })).toBe(0);
      expect((await callRefresh(b.refresh)).status).toBe(200);
    });
  });
});

describe('POST /api/auth/logout', () => {
  it('thu hồi refresh token trong DB và xóa cả 2 cookie', async () => {
    await createUser(creds);
    const { refresh } = await login();

    const res = await request(app).post('/api/auth/logout').set('Cookie', `refreshToken=${refresh}`);
    expect(res.status).toBe(200);
    expectCookiesCleared(res);

    const doc = await RefreshToken.findOne({ tokenHash: hashToken(refresh) });
    expect(doc.revokedAt).toBeInstanceOf(Date);
    expect((await callRefresh(refresh)).status).toBe(401);
  });

  it('chỉ đăng xuất thiết bị hiện tại, thiết bị khác vẫn dùng được', async () => {
    await createUser(creds);
    const a = await login();
    const b = await login();
    await request(app).post('/api/auth/logout').set('Cookie', `refreshToken=${a.refresh}`).expect(200);
    expect((await callRefresh(b.refresh)).status).toBe(200);
  });

  it('chưa đăng nhập vẫn trả 200', async () => {
    await request(app).post('/api/auth/logout').expect(200);
  });
});

describe('POST /api/auth/logout-all', () => {
  it('thu hồi mọi phiên của user (mọi thiết bị)', async () => {
    await createUser(creds);
    const a = await login();
    const b = await login();

    const res = await request(app).post('/api/auth/logout-all').set('Cookie', `accessToken=${a.access}`);
    expect(res.status).toBe(200);
    expectCookiesCleared(res);

    expect((await callRefresh(a.refresh)).status).toBe(401);
    expect((await callRefresh(b.refresh)).status).toBe(401);
  });

  it('không ảnh hưởng phiên của user khác', async () => {
    await createUser(creds);
    await createUser({ email: 'other@test.com', password: 'secret123' });
    const mine = await login();
    const other = await request(app).post('/api/auth/login').send({ email: 'other@test.com', password: 'secret123' });

    await request(app).post('/api/auth/logout-all').set('Cookie', `accessToken=${mine.access}`).expect(200);
    expect((await callRefresh(getCookie(other, 'refreshToken').value)).status).toBe(200);
  });

  it('401 khi chưa đăng nhập', async () => {
    await request(app).post('/api/auth/logout-all').expect(401);
  });
});

describe('Luồng đầy đủ như trình duyệt (agent tự giữ cookie)', () => {
  it('register -> me -> refresh -> me -> logout -> me 401 -> refresh 401', async () => {
    const agent = request.agent(app);
    await agent.post('/api/auth/register').send({ name: 'Flow', ...creds }).expect(201);
    await agent.get('/api/auth/me').expect(200);
    await agent.post('/api/auth/refresh').expect(200);
    await agent.get('/api/auth/me').expect(200);
    await agent.post('/api/auth/logout').expect(200);
    await agent.get('/api/auth/me').expect(401);
    await agent.post('/api/auth/refresh').expect(401);
  });
});

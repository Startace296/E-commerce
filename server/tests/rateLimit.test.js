import { describe, expect, it } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { createUser, getCookie } from './helpers.js';

// supertest gọi từ 127.0.0.1 (loopback) -> Express tin X-Forwarded-For (trust proxy = loopback),
// nên có thể giả lập nhiều người dùng ở các IP khác nhau.
const fromIp = (req, ip) => req.set('X-Forwarded-For', ip);

const login = (body, ip = '203.0.113.1') => fromIp(request(app).post('/api/auth/login').send(body), ip);

describe('Rate limit: đăng nhập', () => {
  it('sai 5 lần -> lần thứ 6 bị chặn 429, kể cả khi nhập đúng mật khẩu', async () => {
    await createUser({ email: 'victim@test.com', password: 'secret123' });

    for (let i = 0; i < 5; i++) {
      expect((await login({ email: 'victim@test.com', password: 'wrong' })).status).toBe(401);
    }

    const blocked = await login({ email: 'victim@test.com', password: 'secret123' });
    expect(blocked.status).toBe(429);
    expect(blocked.body.message).toMatch(/quá nhiều lần/);
    expect(blocked.headers['retry-after']).toBeDefined();
    expect(getCookie(blocked, 'accessToken')).toBeNull();
  });

  it('đăng nhập thành công không bị tính vào giới hạn', async () => {
    await createUser({ email: 'ok@test.com', password: 'secret123' });
    for (let i = 0; i < 8; i++) {
      expect((await login({ email: 'ok@test.com', password: 'secret123' })).status).toBe(200);
    }
  });

  it('bị chặn email này không ảnh hưởng email khác, hay IP khác', async () => {
    await createUser({ email: 'a@test.com', password: 'secret123' });
    await createUser({ email: 'b@test.com', password: 'secret123' });
    for (let i = 0; i < 5; i++) await login({ email: 'a@test.com', password: 'wrong' });

    expect((await login({ email: 'a@test.com', password: 'secret123' })).status).toBe(429);
    expect((await login({ email: 'b@test.com', password: 'secret123' })).status).toBe(200);
    // Người dùng thật ở IP khác vẫn đăng nhập được
    expect((await login({ email: 'a@test.com', password: 'secret123' }, '198.51.100.7')).status).toBe(200);
  });

  it('email viết hoa/thường khác nhau vẫn tính chung', async () => {
    await createUser({ email: 'case@test.com', password: 'secret123' });
    for (const email of ['case@test.com', 'CASE@test.com', ' Case@Test.com ', 'case@TEST.COM', 'cAsE@test.com']) {
      await login({ email, password: 'wrong' });
    }
    expect((await login({ email: 'case@test.com', password: 'secret123' })).status).toBe(429);
  });

  it('dò mật khẩu phân tán qua nhiều IP: 20 lần sai / email -> chặn mọi IP', async () => {
    await createUser({ email: 'target@test.com', password: 'secret123' });

    // Mỗi IP chỉ thử 2 lần (dưới ngưỡng 5/IP) nhưng tổng 20 lần
    for (let i = 0; i < 20; i++) {
      const res = await login({ email: 'target@test.com', password: 'wrong' }, `10.0.${Math.floor(i / 2)}.1`);
      expect(res.status).toBe(401);
    }

    const res = await login({ email: 'target@test.com', password: 'secret123' }, '192.0.2.99');
    expect(res.status).toBe(429);
    expect(res.body.message).toMatch(/tạm khóa/);
  });
});

describe('Rate limit: đăng ký', () => {
  it('tối đa 10 tài khoản / giờ / IP', async () => {
    const register = (i, ip = '203.0.113.5') =>
      fromIp(
        request(app).post('/api/auth/register').send({ name: 'Spam', email: `spam${i}@test.com`, password: 'secret123' }),
        ip
      );

    for (let i = 0; i < 10; i++) expect((await register(i)).status).toBe(201);
    expect((await register(10)).status).toBe(429);
    expect((await register(11, '198.51.100.20')).status).toBe(201); // IP khác không bị ảnh hưởng
  });
});

describe('Rate limit: refresh', () => {
  it('tối đa 100 lần / 15 phút / IP', async () => {
    const refresh = () => fromIp(request(app).post('/api/auth/refresh'), '203.0.113.9');
    for (let i = 0; i < 100; i++) expect((await refresh()).status).toBe(401);
    expect((await refresh()).status).toBe(429);
  });
});

describe('Rate limit: đổi mật khẩu', () => {
  it('sai mật khẩu hiện tại 5 lần -> bị chặn theo tài khoản', async () => {
    const { token } = await createUser({ email: 'cp@test.com', password: 'secret123' });
    const change = (currentPassword, ip) =>
      fromIp(
        request(app)
          .patch('/api/auth/password')
          .set('Cookie', `accessToken=${token}`)
          .send({ currentPassword, newPassword: 'newpass456' }),
        ip
      );

    for (let i = 0; i < 5; i++) expect((await change('wrong', `10.1.0.${i}`)).status).toBe(400);
    // Đổi IP cũng không lách được vì giới hạn theo tài khoản
    expect((await change('secret123', '192.0.2.1')).status).toBe(429);
  });
});

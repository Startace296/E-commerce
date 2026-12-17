import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';

// nodemailer giả: ghi lại email thay vì gửi qua mạng
const sent = vi.hoisted(() => ({ list: [], fail: false }));
vi.mock('nodemailer', () => ({
  default: {
    createTransport: () => ({
      sendMail: async (msg) => {
        if (sent.fail) throw new Error('SMTP từ chối');
        sent.list.push(msg);
        return { messageId: 'x' };
      },
    }),
  },
}));

const { env } = await import('../src/config/env.js');
const { default: app } = await import('../src/app.js');
const { resetMailTransport } = await import('../src/services/mail/mail.service.js');
const { default: User } = await import('../src/models/auth/User.js');
const { default: EmailToken } = await import('../src/models/auth/EmailToken.js');
const { default: RefreshToken } = await import('../src/models/auth/RefreshToken.js');
const { hashToken } = await import('../src/utils/token.js');
const { bearer, createUser, getCookie } = await import('./helpers.js');
const { ADDRESS, createProductWithStock } = await import('./shop.helpers.js');

const original = { ...env.mail };
beforeEach(() => {
  sent.list = [];
  sent.fail = false;
  resetMailTransport();
  Object.assign(env.mail, { host: 'smtp.test.local', user: 'u', pass: 'p' });
});
afterEach(() => {
  Object.assign(env.mail, original);
  resetMailTransport();
});

const EMAIL = 'lan@test.com';
const NEW_PW = 'matkhaumoi1';
const post = (path, body = {}, ip = '203.0.113.1') =>
  request(app).post(`/api/auth/${path}`).set('X-Forwarded-For', ip).send(body);
const login = (password, email = EMAIL) => post('login', { email, password });

async function nextMail(n = 1) {
  await vi.waitFor(() => expect(sent.list).toHaveLength(n));
  const mail = sent.list[n - 1];
  return { ...mail, token: mail.text.match(/token=([\w-]+)/)[1] };
}

async function requestReset(n = 1) {
  expect((await post('forgot-password', { email: EMAIL })).status).toBe(200);
  return nextMail(n);
}

// Cho việc chạy nền (nếu có) kịp xong trước khi khẳng định "không gửi gì"
const settle = () => new Promise((r) => setTimeout(r, 150));

describe('Quên mật khẩu', () => {
  it('gửi link đặt lại, hạn 30 phút; DB chỉ lưu hash', async () => {
    await createUser({ email: EMAIL });
    const mail = await requestReset();
    expect(mail.to).toBe(EMAIL);
    expect(mail.html).toContain(`${env.publicSiteUrl}/reset-password?token=${mail.token}`);

    const doc = await EmailToken.findOne();
    expect(doc.tokenHash).toBe(hashToken(mail.token));
    expect(JSON.stringify(doc)).not.toContain(mail.token);
    expect(Math.abs(doc.expiresAt - Date.now() - 30 * 60 * 1000)).toBeLessThan(10_000);
  });

  it('email không tồn tại / tài khoản bị khóa: trả lời y hệt, không gửi email', async () => {
    await createUser({ email: EMAIL });
    await createUser({ email: 'khoa@test.com', isLocked: true });
    const known = await post('forgot-password', { email: EMAIL });
    await nextMail();
    for (const email of ['la@test.com', 'khoa@test.com']) {
      const res = await post('forgot-password', { email });
      expect([res.status, res.body]).toEqual([known.status, known.body]);
    }
    await settle();
    expect(sent.list).toHaveLength(1);
  });

  it('400 email sai / không phải chuỗi; 503 khi shop chưa bật SMTP', async () => {
    expect((await post('forgot-password', { email: 'abc' })).status).toBe(400);
    expect((await post('forgot-password', { email: { $ne: null } })).status).toBe(400);
    env.mail.host = '';
    expect((await post('forgot-password', { email: EMAIL })).status).toBe(503);
  });

  it('tối đa 5 lần / giờ / email (mọi IP, cả email không tồn tại) và 10 lần / giờ / IP', async () => {
    for (let i = 0; i < 5; i++) {
      expect((await post('forgot-password', { email: 'x@test.com' }, `10.0.0.${i}`)).status).toBe(200);
    }
    expect((await post('forgot-password', { email: 'X@test.com' }, '10.0.0.9')).status).toBe(429);

    for (let i = 0; i < 10; i++) {
      expect((await post('forgot-password', { email: `y${i}@test.com` })).status).toBe(200);
    }
    expect((await post('forgot-password', { email: 'y99@test.com' })).status).toBe(429);
  });
});

describe('Đặt lại mật khẩu', () => {
  it('đổi được mật khẩu, đăng xuất mọi thiết bị, coi như email đã xác thực', async () => {
    await createUser({ email: EMAIL, password: 'matkhaucu1', emailVerified: false });
    const refresh = getCookie(await login('matkhaucu1'), 'refreshToken').value;
    const { token } = await requestReset();

    const res = await post('reset-password', { token, password: NEW_PW });
    expect(res.status).toBe(200);
    expect(getCookie(res, 'refreshToken').value).toBe(''); // không tự đăng nhập

    expect(await RefreshToken.countDocuments({ revokedAt: null })).toBe(0);
    await request(app).post('/api/auth/refresh').set('Cookie', `refreshToken=${refresh}`).expect(401);
    expect((await login('matkhaucu1')).status).toBe(401);
    expect((await login(NEW_PW)).status).toBe(200);
    expect((await User.findOne({ email: EMAIL })).emailVerified).toBe(true);
  });

  it('link dùng một lần; dùng 1 link thì các link đã gửi trước cũng hết hiệu lực', async () => {
    await createUser({ email: EMAIL });
    const first = await requestReset(1);
    const second = await requestReset(2);
    expect((await post('reset-password', { token: second.token, password: NEW_PW })).status).toBe(200);
    for (const { token } of [first, second]) {
      expect((await post('reset-password', { token, password: 'khac12345' })).status).toBe(400);
    }
  });

  it('2 request cùng lúc với 1 link: chỉ 1 cái thành công', async () => {
    await createUser({ email: EMAIL });
    const { token } = await requestReset();
    const res = await Promise.all(['motmotmot', 'haihaihai'].map((password) => post('reset-password', { token, password })));
    expect(res.map((r) => r.status).sort()).toEqual([200, 400]);
  });

  it('từ chối link hết hạn, link xác thực email, tài khoản bị khóa sau khi gửi', async () => {
    const { user } = await createUser({ email: EMAIL });
    const expired = await requestReset(1);
    await EmailToken.updateMany({}, { expiresAt: new Date(Date.now() - 1000) });
    expect((await post('reset-password', { token: expired.token, password: NEW_PW })).status).toBe(400);

    const other = 'a'.repeat(43);
    await EmailToken.create({
      user: user._id, type: 'verify_email', email: EMAIL, tokenHash: hashToken(other), expiresAt: new Date(Date.now() + 60_000),
    });
    expect((await post('reset-password', { token: other, password: NEW_PW })).status).toBe(400);

    const locked = await requestReset(2);
    await User.updateOne({ _id: user._id }, { isLocked: true });
    expect((await post('reset-password', { token: locked.token, password: NEW_PW })).status).toBe(400);
  });

  it('mật khẩu mới không hợp lệ: báo lỗi và link vẫn còn dùng được', async () => {
    await createUser({ email: EMAIL });
    const { token } = await requestReset();
    const bad = await post('reset-password', { token, password: '123' });
    expect(bad.status).toBe(400);
    expect(bad.body.errors.password).toBeDefined();
    expect((await post('reset-password', { token: { $ne: null }, password: NEW_PW })).status).toBe(400);
    expect((await post('reset-password', { token, password: NEW_PW })).status).toBe(200);
  });

  it('đã bị chặn vì nhập sai 5 lần: đặt lại xong đăng nhập được ngay', async () => {
    await createUser({ email: EMAIL });
    for (let i = 0; i < 5; i++) await login('sai-mat-khau');
    expect((await login('secret123')).status).toBe(429);
    const { token } = await requestReset();
    await post('reset-password', { token, password: NEW_PW }).expect(200);
    expect((await login(NEW_PW)).status).toBe(200);
  });

  it('đổi mật khẩu trong trang tài khoản làm link "quên mật khẩu" hết hiệu lực', async () => {
    const { token: access } = await createUser({ email: EMAIL });
    const { token } = await requestReset();
    await request(app).patch('/api/auth/password').set(bearer(access))
      .send({ currentPassword: 'secret123', newPassword: 'doitrongtrang' }).expect(200);
    expect((await post('reset-password', { token, password: NEW_PW })).status).toBe(400);
  });

  it('thử token quá 20 lần / 15 phút / IP -> 429', async () => {
    for (let i = 0; i < 20; i++) await post('reset-password', { token: 'b'.repeat(43), password: NEW_PW });
    expect((await post('reset-password', { token: 'b'.repeat(43), password: NEW_PW })).status).toBe(429);
  });
});

describe('Xác thực email', () => {
  const input = { name: '<b>Lan</b>', email: EMAIL, password: 'secret123' };
  async function register() {
    const res = await post('register', input);
    expect(res.status).toBe(201);
    return { res, auth: bearer(getCookie(res, 'accessToken').value) };
  }
  const resend = (auth, body = {}) => request(app).post('/api/auth/verify-email/resend').set(auth).send(body);

  it('đăng ký -> nhận link, bấm link -> đã xác thực; link chỉ dùng một lần', async () => {
    const { res, auth } = await register();
    expect(res.body.user.emailVerified).toBe(false);
    const { token, html } = await nextMail();
    expect(html).toContain('&lt;b&gt;Lan');
    expect((await post('verify-email', { token })).status).toBe(200);
    const me = await request(app).get('/api/auth/me').set(auth);
    expect(me.body.user.emailVerified).toBe(true);
    expect((await post('verify-email', { token })).status).toBe(400);
    expect((await resend(auth)).status).toBe(409);
  });

  it('không tự gán emailVerified khi đăng ký; SMTP lỗi thì đăng ký vẫn thành công', async () => {
    sent.fail = true;
    const res = await post('register', { ...input, emailVerified: true });
    expect(res.status).toBe(201);
    expect(res.body.user.emailVerified).toBe(false);
  });

  it('chưa bật SMTP: không đòi xác thực', async () => {
    env.mail.host = '';
    const { res } = await register();
    expect(res.body.user.emailVerified).toBeUndefined();
    expect(await EmailToken.countDocuments()).toBe(0);
  });

  it('chưa xác thực thì không đặt được hàng (403), xác thực xong đặt được', async () => {
    const { auth } = await register();
    const { token } = await nextMail();
    const p = await createProductWithStock();
    await request(app).post('/api/cart/items').set(auth).send({ productId: String(p._id), variantId: String(p.variants[0]._id) });
    const order = () => request(app).post('/api/orders').set(auth).send({ address: ADDRESS });

    const blocked = await order();
    expect(blocked.status).toBe(403);
    expect(blocked.body.message).toMatch(/xác thực email/);
    await post('verify-email', { token }).expect(200);
    expect((await order()).status).toBe(201);
  });

  it('shop tắt SMTP sau đó: tài khoản chưa xác thực không bị chặn đặt hàng', async () => {
    const { token } = await createUser({ emailVerified: false });
    env.mail.host = '';
    const res = await request(app).post('/api/orders').set(bearer(token)).send({ address: ADDRESS });
    expect(res.status).not.toBe(403);
  });

  it('gửi lại kèm email mới: sửa được địa chỉ sai, link gửi tới địa chỉ cũ hết hiệu lực', async () => {
    const { auth } = await register();
    const old = await nextMail();
    const res = await resend(auth, { email: ' Dung@Test.com ' });
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ email: 'dung@test.com', emailVerified: false });
    const fresh = await nextMail(2);
    expect(fresh.to).toBe('dung@test.com');
    expect((await post('verify-email', { token: old.token })).status).toBe(400);
    expect((await post('verify-email', { token: fresh.token })).status).toBe(200);
  });

  it('không đổi sang email của người khác, email sai; không đổi được email khi đã xác thực', async () => {
    await createUser({ email: 'cochu@test.com' });
    const { auth } = await register();
    await nextMail();
    expect((await resend(auth, { email: 'cochu@test.com' })).status).toBe(409);
    expect((await resend(auth, { email: 'abc' })).status).toBe(400);

    const { user, token } = await createUser(); // tài khoản cũ, không có emailVerified
    expect((await resend(bearer(token), { email: 'moi@test.com' })).status).toBe(409);
    expect((await User.findById(user._id)).email).toBe(user.email);
  });

  it('gửi lại: cần đăng nhập, báo lỗi khi SMTP hỏng, tối đa 5 lần / giờ', async () => {
    await request(app).post('/api/auth/verify-email/resend').expect(401);
    const { token } = await createUser({ emailVerified: false });
    sent.fail = true;
    expect((await resend(bearer(token))).status).toBe(502);
    sent.fail = false;
    for (let i = 0; i < 4; i++) expect((await resend(bearer(token))).status).toBe(200);
    expect((await resend(bearer(token))).status).toBe(429);
  });
});

describe('Header bảo mật', () => {
  it('API có header của helmet, không lộ Express', async () => {
    const { headers } = await request(app).get('/api/health');
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['strict-transport-security']).toBeDefined();
    expect(headers['content-security-policy']).toBeDefined();
    expect(headers['x-powered-by']).toBeUndefined();
  });
});

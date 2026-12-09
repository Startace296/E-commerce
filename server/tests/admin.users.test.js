import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import Order from '../src/models/order/Order.js';
import RefreshToken from '../src/models/auth/RefreshToken.js';
import { bearer, createAdmin, getCookie } from './helpers.js';
import { ADDRESS, loginAs } from './shop.helpers.js';

let admin;
let adminUser;
beforeEach(async () => {
  const a = await createAdmin();
  adminUser = a.user;
  admin = bearer(a.token);
});

const lock = (id, body) => request(app).patch(`/api/admin/users/${id}/lock`).set(admin).send(body);

async function orderFor(user, status, total) {
  return Order.create({
    orderNumber: `DH261201${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
    user: user._id,
    status,
    items: [{ product: user._id, variant: user._id, name: 'SP', slug: 'sp', variantName: '30ml', sku: 'SP', price: total, quantity: 1, lineTotal: total }],
    shippingAddress: ADDRESS,
    subtotal: total,
    shippingFee: 0,
    total,
  });
}

describe('Admin: danh sách / chi tiết người dùng', () => {
  it('chưa đăng nhập 401, khách thường 403', async () => {
    const me = await loginAs();
    expect((await request(app).get('/api/admin/users')).status).toBe(401);
    expect((await request(app).get('/api/admin/users').set(me.auth)).status).toBe(403);
    expect((await request(app).patch(`/api/admin/users/${me.user._id}/lock`).set(me.auth).send({ locked: true })).status).toBe(403);
  });

  it('danh sách mới nhất trước, kèm số đơn và tổng đã chi (chỉ đơn đã giao); không lộ mật khẩu', async () => {
    const hoa = await loginAs({ name: 'Hoa', email: `hoa${Date.now()}@test.com` });
    await orderFor(hoa.user, 'delivered', 300000);
    await orderFor(hoa.user, 'delivered', 200000);
    await orderFor(hoa.user, 'cancelled', 999000);
    await loginAs({ name: 'Lan' });

    const res = await request(app).get('/api/admin/users').set(admin);
    expect(res.status).toBe(200);
    expect(res.body.items.map((u) => u.name)).toEqual(['Lan', 'Hoa', adminUser.name]);
    expect(res.body.items[1]).toMatchObject({ orderCount: 3, totalSpent: 500000, isLocked: false, role: 'user' });
    expect(res.body.items[1]).not.toHaveProperty('password');
    expect(res.body.counts).toEqual({ all: 3, active: 3, locked: 0 });
  });

  it('lọc trạng thái / vai trò, tìm theo tên, email, SĐT', async () => {
    const hoa = await loginAs({ name: 'Nguyễn Thị Hoa', email: 'hoa.nguyen@example.com', phone: '0912345678' });
    await loginAs({ name: 'Lan' });
    await lock(hoa.user._id, { locked: true });
    const names = async (qs) => (await request(app).get(`/api/admin/users?${qs}`).set(admin)).body.items.map((u) => u.name);

    expect(await names('status=locked')).toEqual(['Nguyễn Thị Hoa']);
    expect(await names('status=active&role=user')).toEqual(['Lan']);
    expect(await names('role=admin')).toEqual([adminUser.name]);
    expect(await names('q=thị hoa')).toEqual(['Nguyễn Thị Hoa']);
    expect(await names('q=hoa.nguyen@')).toEqual(['Nguyễn Thị Hoa']);
    expect(await names('q=0912 345')).toEqual(['Nguyễn Thị Hoa']);
    expect(await names(`q=${encodeURIComponent('(.*')}`)).toEqual([]);
  });

  it('chi tiết: thống kê, 5 đơn gần nhất, sổ địa chỉ; id sai / không có -> 404', async () => {
    const hoa = await loginAs({ addresses: [ADDRESS] });
    for (let i = 0; i < 6; i++) await orderFor(hoa.user, 'pending', 1000);
    const res = await request(app).get(`/api/admin/users/${hoa.user._id}`).set(admin);
    expect(res.body.user).toMatchObject({ orderCount: 6, totalSpent: 0 });
    expect(res.body.user.recentOrders).toHaveLength(5);
    expect(res.body.user.addresses[0]).toMatchObject({ street: ADDRESS.street });
    expect((await request(app).get('/api/admin/users/abc').set(admin)).status).toBe(404);
    expect((await request(app).get('/api/admin/users/507f1f77bcf86cd799439011').set(admin)).status).toBe(404);
  });
});

describe('Admin: khóa / mở khóa tài khoản', () => {
  it('khóa: phiên đang mở bị từ chối ngay (401), refresh thất bại, không đăng nhập lại được (403 kèm lý do)', async () => {
    const email = `lock${Date.now()}@test.com`;
    const login = await request(app).post('/api/auth/register').send({ name: 'Khách', email, password: 'secret123' });
    const access = getCookie(login, 'accessToken').value;
    const refresh = getCookie(login, 'refreshToken').value;
    const userId = login.body.user._id;
    const asUser = { Cookie: `accessToken=${access}` };
    expect((await request(app).get('/api/auth/me').set(asUser)).status).toBe(200);

    const res = await lock(userId, { locked: true, reason: 'Bom hàng nhiều lần' });
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ isLocked: true, lockReason: 'Bom hàng nhiều lần' });

    // Access token còn hạn nhưng tài khoản bị khóa -> 401 (client sẽ tự đăng xuất)
    const me = await request(app).get('/api/auth/me').set(asUser);
    expect(me.status).toBe(401);
    expect(me.body.message).toBe('Tài khoản đã bị khóa');
    // Mọi phiên bị thu hồi
    expect(await RefreshToken.countDocuments({ user: userId, revokedAt: null })).toBe(0);
    expect((await request(app).post('/api/auth/refresh').set('Cookie', `refreshToken=${refresh}`)).status).toBe(401);
    // Đúng mật khẩu -> 403 kèm lý do; sai mật khẩu -> vẫn thông báo chung (không lộ bị khóa)
    const relogin = await request(app).post('/api/auth/login').send({ email, password: 'secret123' });
    expect(relogin.status).toBe(403);
    expect(relogin.body.message).toMatch(/Tài khoản đã bị khóa\. Lý do: Bom hàng nhiều lần/);
    const wrong = await request(app).post('/api/auth/login').send({ email, password: 'sai-mat-khau' });
    expect(wrong.status).toBe(401);
    expect(wrong.body.message).toBe('Email hoặc mật khẩu không đúng');

    // Mở khóa -> đăng nhập lại được
    const unlocked = await lock(userId, { locked: false });
    expect(unlocked.body.user).toMatchObject({ isLocked: false, lockReason: '', lockedAt: null });
    expect((await request(app).post('/api/auth/login').send({ email, password: 'secret123' })).status).toBe(200);
  });

  it('không tự khóa mình (400), không khóa admin khác (409)', async () => {
    const self = await lock(adminUser._id, { locked: true });
    expect(self.status).toBe(400);
    const other = await createAdmin();
    const res = await lock(other.user._id, { locked: true });
    expect(res.status).toBe(409);
    expect(res.body.message).toBe('Không thể khóa tài khoản admin');
  });

  it('dữ liệu sai -> 400; người dùng không có -> 404', async () => {
    const me = await loginAs();
    for (const body of [{}, { locked: 'true' }, { locked: true, reason: 'x'.repeat(301) }]) {
      expect((await lock(me.user._id, body)).status, JSON.stringify(body).slice(0, 40)).toBe(400);
    }
    expect((await lock('507f1f77bcf86cd799439011', { locked: true })).status).toBe(404);
  });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';

vi.mock('../src/services/catalog/storefront.service.js', async (importOriginal) => ({
  ...(await importOriginal()),
  notifyStorefront: vi.fn(async () => ({ ok: true })),
}));

const { default: app } = await import('../src/app.js');
const { default: Coupon } = await import('../src/models/order/Coupon.js');
const { default: Order } = await import('../src/models/order/Order.js');
const { computeDiscount, couponState } = await import('../src/services/order/coupon.service.js');
const { bearer, createAdmin } = await import('./helpers.js');
const { ADDRESS, createProductWithStock, loginAs, stockOf } = await import('./shop.helpers.js');

let admin;
let me;
let serum;
beforeEach(async () => {
  admin = bearer((await createAdmin()).token);
  me = await loginAs({ name: 'Khách A' });
  serum = await createProductWithStock({ name: 'Serum', variants: [{ name: '30ml', price: 200000, stock: 5 }] });
});

const DAY = 24 * 3600 * 1000;
const makeCoupon = (overrides = {}) =>
  Coupon.create({ code: 'GIAM10', type: 'percent', value: 10, minSubtotal: 0, perUserLimit: 1, ...overrides });
const addToCart = (who, quantity = 1, product = serum) =>
  request(app)
    .post('/api/cart/items')
    .set(who.auth)
    .send({ productId: String(product._id), variantId: String(product.variants[0]._id), quantity });
const check = (who, code) => request(app).post('/api/coupons/check').set(who.auth).send({ code });
const placeOrder = (who, body = {}) => request(app).post('/api/orders').set(who.auth).send({ address: ADDRESS, ...body });

describe('Tính số tiền giảm', () => {
  it('% làm tròn xuống, giới hạn mức giảm tối đa; số tiền cố định không vượt tạm tính', () => {
    expect(computeDiscount({ type: 'percent', value: 15, maxDiscount: null }, 333333)).toBe(49999);
    expect(computeDiscount({ type: 'percent', value: 50, maxDiscount: 100000 }, 1000000)).toBe(100000);
    expect(computeDiscount({ type: 'fixed', value: 50000 }, 30000)).toBe(30000);
  });

  it('trạng thái: tắt, hết hạn, hết lượt, sắp áp dụng, đang áp dụng', () => {
    const now = new Date('2026-12-01');
    const base = { isActive: true, expiresAt: null, startsAt: null, usageLimit: null, usedCount: 0 };
    expect(couponState({ ...base, isActive: false }, now)).toBe('inactive');
    expect(couponState({ ...base, expiresAt: new Date('2026-11-30') }, now)).toBe('expired');
    expect(couponState({ ...base, usageLimit: 2, usedCount: 2 }, now)).toBe('used-up');
    expect(couponState({ ...base, startsAt: new Date('2026-12-05') }, now)).toBe('scheduled');
    expect(couponState(base, now)).toBe('active');
  });
});

describe('Admin: mã giảm giá', () => {
  const create = (body) => request(app).post('/api/admin/coupons').set(admin).send(body);

  it('khách thường 403; tạo mã (chữ thường thành chữ hoa), trùng mã 409', async () => {
    expect((await request(app).get('/api/admin/coupons').set(me.auth)).status).toBe(403);
    const res = await create({ code: 'chaohe', type: 'fixed', value: 30000, minSubtotal: 200000, usageLimit: 100 });
    expect(res.status).toBe(201);
    expect(res.body.coupon).toMatchObject({ code: 'CHAOHE', type: 'fixed', value: 30000, usedCount: 0, perUserLimit: null, state: 'active' });
    expect((await create({ code: 'CHAOHE', type: 'fixed', value: 1000 })).status).toBe(409);
  });

  it('dữ liệu sai: mã có dấu / khoảng trắng, % > 100, thiếu mức giảm, hết hạn trước ngày bắt đầu', async () => {
    const res = await create({ code: 'giảm giá', type: 'percent', value: 120, startsAt: '2026-12-10', expiresAt: '2026-12-01' });
    expect(res.status).toBe(400);
    expect(Object.keys(res.body.errors).sort()).toEqual(['code', 'expiresAt', 'value']);
    expect((await create({ code: 'ABC', type: 'fixed' })).body.errors.value).toBeDefined();
    expect((await create({ code: 'ABC', type: 'bogo', value: 1 })).body.errors.type).toBeDefined();
  });

  it('danh sách lọc theo trạng thái; tắt / bật mã', async () => {
    const now = Date.now();
    const on = await makeCoupon({ code: 'DANGCHAY' });
    await makeCoupon({ code: 'HETHAN', expiresAt: new Date(now - DAY), startsAt: new Date(now - 2 * DAY) });
    await makeCoupon({ code: 'DATAT', isActive: false });
    const codes = async (state) => (await request(app).get(`/api/admin/coupons?state=${state}`).set(admin)).body.items.map((c) => c.code);
    expect(await codes('active')).toEqual(['DANGCHAY']);
    expect(await codes('expired')).toEqual(['HETHAN']);
    expect(await codes('inactive')).toEqual(['DATAT']);

    const off = await request(app).patch(`/api/admin/coupons/${on._id}/status`).set(admin).send({ isActive: false });
    expect(off.body.coupon.state).toBe('inactive');
  });

  it('mã đã có người dùng: không đổi chữ mã, không xóa được (chỉ tắt); chưa ai dùng thì xóa được', async () => {
    const used = await makeCoupon({ usedCount: 1 });
    const put = await request(app).put(`/api/admin/coupons/${used._id}`).set(admin).send({ code: 'KHAC', type: 'percent', value: 10 });
    expect(put.status).toBe(409);
    const putSame = await request(app).put(`/api/admin/coupons/${used._id}`).set(admin).send({ code: 'GIAM10', type: 'percent', value: 20 });
    expect(putSame.body.coupon.value).toBe(20);
    expect((await request(app).delete(`/api/admin/coupons/${used._id}`).set(admin)).status).toBe(409);

    const fresh = await makeCoupon({ code: 'MOI' });
    expect((await request(app).delete(`/api/admin/coupons/${fresh._id}`).set(admin)).status).toBe(204);
    expect((await request(app).delete(`/api/admin/coupons/${fresh._id}`).set(admin)).status).toBe(404);
  });
});

describe('Khách: kiểm tra mã ở trang thanh toán', () => {
  it('tính theo giỏ hàng trên server; giỏ trống báo lỗi; gõ chữ thường vẫn khớp', async () => {
    await makeCoupon({ maxDiscount: 30000 });
    expect((await check(me, 'GIAM10')).status).toBe(400);
    await addToCart(me, 2); // 400k -> 10% = 40k, tối đa 30k
    const res = await check(me, 'giam10');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ coupon: { code: 'GIAM10', type: 'percent', value: 10, maxDiscount: 30000 }, discount: 30000 });
  });

  it('báo đúng lý do: không tồn tại, đã tắt, chưa tới ngày, hết hạn, hết lượt, chưa đủ đơn tối thiểu', async () => {
    await addToCart(me, 1); // 200k
    const now = Date.now();
    await makeCoupon({ code: 'TAT', isActive: false });
    await makeCoupon({ code: 'SAP', startsAt: new Date(now + DAY) });
    await makeCoupon({ code: 'HETHAN', startsAt: new Date(now - 2 * DAY), expiresAt: new Date(now - DAY) });
    await makeCoupon({ code: 'HETLUOT', usageLimit: 3, usedCount: 3 });
    await makeCoupon({ code: 'TOITHIEU', minSubtotal: 300000 });
    const msg = async (code) => (await check(me, code)).body.message;
    expect(await msg('KHONGCO')).toMatch(/không tồn tại/);
    expect(await msg('TAT')).toMatch(/không tồn tại hoặc đã ngừng/);
    expect(await msg('SAP')).toMatch(/chưa đến thời gian/);
    expect(await msg('HETHAN')).toMatch(/hết hạn/);
    expect(await msg('HETLUOT')).toMatch(/hết lượt/);
    expect(await msg('TOITHIEU')).toMatch(/300\.000/);
  });
});

describe('Đặt hàng có mã giảm giá', () => {
  it('server tự tính giảm (bỏ qua số client gửi), tăng lượt dùng; miễn phí giao hàng xét theo tạm tính trước giảm', async () => {
    const c = await makeCoupon({ code: 'GIAM50K', type: 'fixed', value: 50000 });
    await addToCart(me, 3); // 600k >= 500k -> miễn phí giao hàng dù sau giảm còn 550k... vẫn miễn phí
    const res = await placeOrder(me, { couponCode: 'giam50k', discount: 999999, expectedTotal: 550000 });
    expect(res.status).toBe(201);
    expect(res.body.order).toMatchObject({
      subtotal: 600000,
      discount: 50000,
      shippingFee: 0,
      total: 550000,
      coupon: { code: 'GIAM50K', type: 'fixed', value: 50000 },
    });
    expect((await Coupon.findById(c._id)).usedCount).toBe(1);
  });

  it('mỗi khách dùng 1 lần; hủy đơn thì trả lại lượt, dùng lại được', async () => {
    const c = await makeCoupon();
    await addToCart(me, 1);
    const first = await placeOrder(me, { couponCode: 'GIAM10' });
    expect(first.body.order.discount).toBe(20000);

    await addToCart(me, 1);
    const second = await placeOrder(me, { couponCode: 'GIAM10' });
    expect(second.status).toBe(400);
    expect(second.body.message).toMatch(/hết lượt của mã/);
    // Đặt thất bại: giỏ còn nguyên, kho không bị trừ thêm
    expect(await stockOf(serum)).toBe(4);

    await request(app).post(`/api/orders/${first.body.order.orderNumber}/cancel`).set(me.auth).send({});
    expect((await Coupon.findById(c._id)).usedCount).toBe(0);
    const third = await placeOrder(me, { couponCode: 'GIAM10' });
    expect(third.status).toBe(201);
    expect((await Coupon.findById(c._id)).usedCount).toBe(1);
  });

  it('tổng tiền khách thấy khác tổng mới (vd. mã vừa đổi mức giảm) -> 409, không giữ lượt', async () => {
    const c = await makeCoupon({ type: 'fixed', value: 20000 });
    await addToCart(me, 1);
    const res = await placeOrder(me, { couponCode: 'GIAM10', expectedTotal: 200000 + 30000 - 10000 });
    expect(res.status).toBe(409);
    expect((await Coupon.findById(c._id)).usedCount).toBe(0);
  });

  it('hết hàng giữa chừng: trả lại lượt mã (không transaction)', async () => {
    const c = await makeCoupon({ usageLimit: 5 });
    const toner = await createProductWithStock({ name: 'Toner', variants: [{ name: '100ml', price: 100000, stock: 1 }] });
    await addToCart(me, 1);
    await addToCart(me, 1, toner);
    // Người khác mua mất món cuối sau khi khách đã cho vào giỏ
    const other = await loginAs({ name: 'Khách B' });
    await addToCart(other, 1, toner);
    expect((await placeOrder(other)).status).toBe(201);

    const res = await placeOrder(me, { couponCode: 'GIAM10' });
    expect(res.status).toBe(409);
    expect((await Coupon.findById(c._id)).usedCount).toBe(0);
  });

  it('2 khách cùng dùng lượt cuối: chỉ 1 người được', async () => {
    const c = await makeCoupon({ usageLimit: 1, perUserLimit: null });
    const other = await loginAs({ name: 'Khách B' });
    await addToCart(me, 1);
    await addToCart(other, 1);
    const results = await Promise.all([placeOrder(me, { couponCode: 'GIAM10' }), placeOrder(other, { couponCode: 'GIAM10' })]);
    // Người chậm hơn bị chặn ở bước kiểm tra mã (400) hoặc bước giữ lượt (409), tùy ai chạy nhanh hơn
    const [ok, rejected] = results.sort((a, b) => a.status - b.status);
    expect(ok.status).toBe(201);
    expect([400, 409]).toContain(rejected.status);
    expect(rejected.body.message).toMatch(/hết lượt sử dụng/);
    expect((await Coupon.findById(c._id)).usedCount).toBe(1);
    expect(await Order.countDocuments({ 'coupon.code': 'GIAM10' })).toBe(1);
  });

  it('mã sai định dạng -> 400 ngay ở validator', async () => {
    await addToCart(me, 1);
    expect((await placeOrder(me, { couponCode: 'mã giảm' })).body.errors.couponCode).toBeDefined();
  });
});

describe('Mã hiện ở trang thanh toán', () => {
  const available = (who) => request(app).get('/api/coupons/available').set(who.auth);

  it('chỉ mã công khai còn áp dụng; kèm số giảm theo giỏ hoặc lý do chưa dùng được; dùng được + giảm nhiều đứng trước', async () => {
    const now = Date.now();
    await makeCoupon({ code: 'RIENG', isPublic: false });
    await makeCoupon({ code: 'TAT', isPublic: true, isActive: false });
    await makeCoupon({ code: 'HETHAN', isPublic: true, startsAt: new Date(now - 2 * DAY), expiresAt: new Date(now - DAY) });
    await makeCoupon({ code: 'SAP', isPublic: true, startsAt: new Date(now + DAY) });
    await makeCoupon({ code: 'HETLUOT', isPublic: true, usageLimit: 1, usedCount: 1 });
    await makeCoupon({ code: 'GIAM10', isPublic: true, type: 'percent', value: 10 });
    await makeCoupon({ code: 'GIAM50K', isPublic: true, type: 'fixed', value: 50000 });
    await makeCoupon({ code: 'DONTO', isPublic: true, type: 'fixed', value: 100000, minSubtotal: 500000 });
    await addToCart(me, 2); // 400k

    const res = await available(me);
    expect(res.status).toBe(200);
    expect(res.body.coupons.map((c) => [c.code, c.eligible, c.discount])).toEqual([
      ['GIAM50K', true, 50000],
      ['GIAM10', true, 40000],
      ['DONTO', false, 0],
    ]);
    expect(res.body.coupons[2].reason).toMatch(/Mua thêm 100\.000/);
    expect(res.body.coupons[0]).not.toHaveProperty('usedCount');
  });

  it('mã khách đã dùng hết lượt -> báo lý do; giỏ trống thì mã có đơn tối thiểu báo mua thêm', async () => {
    await makeCoupon({ code: 'MOTLAN', isPublic: true, type: 'fixed', value: 10000, minSubtotal: 100000 });
    expect((await available(me)).body.coupons[0]).toMatchObject({ eligible: false, reason: expect.stringMatching(/Mua thêm 100\.000/) });
    await addToCart(me, 1);
    expect((await placeOrder(me, { couponCode: 'MOTLAN' })).status).toBe(201);
    await addToCart(me, 1);
    expect((await available(me)).body.coupons[0]).toMatchObject({ code: 'MOTLAN', eligible: false, reason: 'Bạn đã dùng hết lượt của mã này' });
    expect((await request(app).get('/api/coupons/available')).status).toBe(401);
  });

  it('admin bật "hiện ở trang thanh toán" khi tạo / sửa mã', async () => {
    const res = await request(app).post('/api/admin/coupons').set(admin).send({ code: 'CONGKHAI', type: 'fixed', value: 10000, isPublic: true });
    expect(res.body.coupon.isPublic).toBe(true);
    const put = await request(app).put(`/api/admin/coupons/${res.body.coupon._id}`).set(admin).send({ code: 'CONGKHAI', type: 'fixed', value: 10000 });
    expect(put.body.coupon.isPublic).toBe(false);
  });
});

import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import Order from '../src/models/order/Order.js';
import { getDashboardStats, monthRange } from '../src/services/admin/stats.service.js';
import { bearer, createAdmin, createUser } from './helpers.js';
import { ADDRESS } from './shop.helpers.js';

const NOW = new Date('2026-12-01T05:00:00Z'); // 12:00 ngày 1/12/2026 giờ VN

let n = 0;
const P = { serum: '507f1f77bcf86cd799439011', toner: '507f1f77bcf86cd799439012', son: '507f1f77bcf86cd799439013' };
async function order({ user, status = 'delivered', createdAt, deliveredAt, items }) {
  n += 1;
  const lines = items.map(([product, name, qty, price]) => ({
    product: P[product],
    variant: P[product],
    name,
    slug: product,
    variantName: '30ml',
    sku: `SKU-${product}`,
    price,
    quantity: qty,
    lineTotal: qty * price,
  }));
  const total = lines.reduce((s, l) => s + l.lineTotal, 0);
  const doc = await Order.create({
    orderNumber: `DH2612010000${String(n).padStart(2, '0')}`,
    user: user._id,
    status,
    items: lines,
    shippingAddress: ADDRESS,
    subtotal: total,
    shippingFee: 0,
    total,
    deliveredAt: deliveredAt ? new Date(deliveredAt) : null,
  });
  // createdAt không sửa được qua Mongoose -> sửa thẳng trên collection
  await Order.collection.updateOne({ _id: doc._id }, { $set: { createdAt: new Date(createdAt) } });
  return doc;
}

describe('monthRange (giờ Việt Nam)', () => {
  it('12 tháng gần nhất, tính cả tháng hiện tại; bắt đầu 00:00 ngày 1 giờ VN', () => {
    const { keys, start } = monthRange(12, NOW);
    expect(keys[0]).toBe('2026-01');
    expect(keys.at(-1)).toBe('2026-12');
    expect(keys).toHaveLength(12);
    expect(start.toISOString()).toBe('2025-12-31T17:00:00.000Z'); // = 01/01/2026 00:00 giờ VN
  });

  it('qua năm: 3 tháng tính từ tháng 1 thì lùi về năm trước', () => {
    expect(monthRange(3, new Date('2026-01-15T00:00:00Z')).keys).toEqual(['2025-11', '2025-12', '2026-01']);
  });

  it('00:30 ngày 1/12 giờ VN (17:30 ngày 30/11 UTC) đã là tháng 12', () => {
    expect(monthRange(1, new Date('2026-11-30T17:30:00Z')).keys).toEqual(['2026-12']);
  });
});

describe('getDashboardStats', () => {
  let hoa;
  let lan;
  beforeEach(async () => {
    hoa = (await createUser({ name: 'Hoa' })).user;
    lan = (await createUser({ name: 'Lan' })).user;
    await createAdmin();

    // Tháng 11: 2 đơn đã giao; 1 đơn giao 01:00 ngày 1/11 giờ VN (= 18:00 31/10 UTC) -> tháng 11
    await order({ user: hoa, createdAt: '2026-11-02T03:00:00Z', deliveredAt: '2026-11-05T03:00:00Z', items: [['serum', 'Serum B5', 2, 150000]] });
    await order({ user: lan, createdAt: '2026-10-28T03:00:00Z', deliveredAt: '2026-10-31T18:00:00Z', items: [['toner', 'Toner', 1, 100000]] });
    // Tháng 10: 1 đơn đã giao
    await order({ user: hoa, createdAt: '2026-10-01T03:00:00Z', deliveredAt: '2026-10-03T03:00:00Z', items: [['serum', 'Serum B5', 1, 150000], ['son', 'Son', 3, 50000]] });
    // Không tính doanh thu: đang giao, đã hủy
    await order({ user: lan, status: 'shipping', createdAt: '2026-11-20T03:00:00Z', items: [['toner', 'Toner', 4, 100000]] });
    await order({ user: lan, status: 'cancelled', createdAt: '2026-11-21T03:00:00Z', items: [['son', 'Son', 9, 50000]] });
    // Quá 12 tháng: không tính
    await order({ user: hoa, createdAt: '2025-10-01T03:00:00Z', deliveredAt: '2025-10-05T03:00:00Z', items: [['serum', 'Serum B5', 50, 150000]] });
  });

  it('doanh thu = đơn đã giao, theo tháng giao (giờ VN), đủ 12 tháng (tháng trống = 0)', async () => {
    const s = await getDashboardStats({ months: 12, now: NOW });
    expect(s.revenueByMonth).toHaveLength(12);
    const m = Object.fromEntries(s.revenueByMonth.map((r) => [r.month, r]));
    expect(m['2026-11']).toEqual({ month: '2026-11', revenue: 400000, orders: 2 });
    expect(m['2026-10']).toEqual({ month: '2026-10', revenue: 300000, orders: 1 });
    expect(m['2026-12']).toEqual({ month: '2026-12', revenue: 0, orders: 0 });
    expect(s.totals).toMatchObject({ revenue: 700000, deliveredOrders: 3, avgOrderValue: 233333 });
  });

  it('số đơn theo trạng thái (theo ngày đặt), số khách (không tính admin), khách đã mua', async () => {
    const s = await getDashboardStats({ months: 12, now: NOW });
    expect(s.ordersByStatus).toEqual({ pending: 0, confirmed: 0, shipping: 1, delivered: 3, cancelled: 1 });
    expect(s.totals).toMatchObject({ orders: 5, customers: 2, buyers: 2 });
  });

  it('top sản phẩm theo số lượng, không tính đơn đã hủy', async () => {
    const s = await getDashboardStats({ months: 12, now: NOW });
    expect(s.topProducts.map((p) => [p.name, p.quantity, p.revenue])).toEqual([
      ['Toner', 5, 500000],
      ['Serum B5', 3, 450000],
      ['Son', 3, 150000], // không có 9 hộp của đơn đã hủy
    ]);
  });

  it('khoảng 3 tháng: chỉ tính trong khoảng', async () => {
    const s = await getDashboardStats({ months: 3, now: NOW });
    expect(s.revenueByMonth.map((r) => r.month)).toEqual(['2026-10', '2026-11', '2026-12']);
    expect(s.totals.revenue).toBe(700000);
    const one = await getDashboardStats({ months: 1, now: NOW });
    expect(one.totals.revenue).toBe(0);
  });

  it('chưa có đơn nào: mọi số = 0, không lỗi chia cho 0', async () => {
    await Order.deleteMany({});
    const s = await getDashboardStats({ months: 6, now: NOW });
    expect(s.totals).toMatchObject({ revenue: 0, orders: 0, avgOrderValue: 0, buyers: 0 });
    expect(s.topProducts).toEqual([]);
  });
});

describe('GET /api/admin/stats', () => {
  it('chỉ admin; months lạ -> 12', async () => {
    const admin = bearer((await createAdmin()).token);
    const user = bearer((await createUser()).token);
    expect((await request(app).get('/api/admin/stats')).status).toBe(401);
    expect((await request(app).get('/api/admin/stats').set(user)).status).toBe(403);
    const res = await request(app).get('/api/admin/stats?months=6').set(admin);
    expect(res.body.revenueByMonth).toHaveLength(6);
    expect((await request(app).get('/api/admin/stats?months=999').set(admin)).body.revenueByMonth).toHaveLength(12);
  });
});

describe('Thống kê mã giảm giá', () => {
  const withCoupon = async (o, code, discount) => {
    await Order.collection.updateOne(
      { _id: o._id },
      { $set: { coupon: { code, type: 'fixed', value: discount }, discount, total: o.total - discount } }
    );
  };

  it('số lần dùng, tiền đã giảm, doanh số đơn dùng mã; không tính đơn hủy và đơn ngoài khoảng; xếp theo số lần dùng', async () => {
    const { user } = await createUser();
    const at = '2026-11-10T03:00:00Z';
    await withCoupon(await order({ user, createdAt: at, items: [['serum', 'Serum', 1, 300000]] }), 'GIAM50K', 50000);
    await withCoupon(await order({ user, status: 'pending', createdAt: at, items: [['serum', 'Serum', 1, 200000]] }), 'GIAM50K', 50000);
    await withCoupon(await order({ user, createdAt: at, items: [['toner', 'Toner', 1, 400000]] }), 'GIAM10', 40000);
    await withCoupon(await order({ user, status: 'cancelled', createdAt: at, items: [['toner', 'Toner', 1, 400000]] }), 'GIAM10', 40000);
    await withCoupon(await order({ user, createdAt: '2025-06-01T00:00:00Z', items: [['son', 'Son', 1, 100000]] }), 'CU', 10000);
    await order({ user, createdAt: at, items: [['son', 'Son', 1, 100000]] }); // không dùng mã

    const { coupons } = await getDashboardStats({ months: 12, now: NOW });
    expect(coupons).toEqual({
      orders: 3,
      eligibleOrders: 4,
      discount: 140000,
      sales: 250000 + 150000 + 360000,
      top: [
        { code: 'GIAM50K', uses: 2, discount: 100000, sales: 400000 },
        { code: 'GIAM10', uses: 1, discount: 40000, sales: 360000 },
      ],
    });
  });

  it('chưa có đơn dùng mã: số 0, danh sách rỗng', async () => {
    const { coupons } = await getDashboardStats({ months: 3, now: NOW });
    expect(coupons).toEqual({ orders: 0, eligibleOrders: 0, discount: 0, sales: 0, top: [] });
  });
});

import { describe, expect, it } from 'vitest';
import Product from '../src/models/catalog/Product.js';
import Order from '../src/models/order/Order.js';
import User from '../src/models/auth/User.js';
import { seedCatalog } from '../scripts/seed-catalog.js';
import { removeSampleOrders, seedSampleOrders, SAMPLE_DOMAIN } from '../scripts/seed-orders-data.js';
import { getDashboardStats } from '../src/services/admin/stats.service.js';
import { createUser } from './helpers.js';

const NOW = new Date('2026-12-01T05:00:00Z');

describe('Đơn hàng mẫu cho dashboard', () => {
  it('tạo khách + đơn trải 12 tháng, dashboard có số liệu; không đụng tồn kho / số đã bán', async () => {
    await seedCatalog();
    const before = await Product.find({}, { variants: 1, soldCount: 1 }).lean();

    const r = await seedSampleOrders({ now: NOW });
    expect(r.customers).toBe(30);
    expect(r.orders).toBeGreaterThan(100);
    expect(await User.countDocuments({ email: new RegExp(`@${SAMPLE_DOMAIN}$`) })).toBe(30);

    const stats = await getDashboardStats({ months: 12, now: NOW });
    expect(stats.revenueByMonth.filter((m) => m.revenue > 0).length).toBeGreaterThanOrEqual(11);
    expect(stats.totals.revenue).toBeGreaterThan(0);
    expect(stats.topProducts).toHaveLength(5);
    expect(stats.ordersByStatus.cancelled).toBeGreaterThan(0);
    // Chỉ đơn đã xong (đã giao / đã hủy): đơn đang xử lý bị hủy sẽ hoàn kho số chưa từng trừ
    expect(await Order.countDocuments({ status: { $nin: ['delivered', 'cancelled'] } })).toBe(0);
    // Đơn đã giao có ngày giao, không có đơn trong tương lai
    expect(await Order.countDocuments({ status: 'delivered', deliveredAt: null })).toBe(0);
    expect(await Order.countDocuments({ createdAt: { $gt: NOW } })).toBe(0);

    const after = await Product.find({}, { variants: 1, soldCount: 1 }).lean();
    expect(after).toEqual(before);
  });

  it('chạy lại ra cùng dữ liệu (không nhân đôi); --remove chỉ xóa dữ liệu mẫu', async () => {
    await seedCatalog();
    const real = await createUser({ name: 'Khách thật' });
    const first = await seedSampleOrders({ now: NOW });
    const second = await seedSampleOrders({ now: NOW });
    expect(second).toEqual(first);
    expect(await Order.countDocuments()).toBe(first.orders);

    expect(await removeSampleOrders()).toEqual({ customers: 30, orders: first.orders });
    expect(await Order.countDocuments()).toBe(0);
    expect(await User.exists({ _id: real.user._id })).toBeTruthy();
  });

  it('chưa có sản phẩm -> báo lỗi rõ ràng', async () => {
    await expect(seedSampleOrders({ now: NOW })).rejects.toThrow(/npm run seed/);
  });
});

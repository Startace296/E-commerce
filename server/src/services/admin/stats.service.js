import Order, { ORDER_STATUSES } from '../../models/order/Order.js';
import User from '../../models/auth/User.js';

// Số liệu cho trang tổng quan admin (MongoDB aggregation).
//
// Quy ước:
// - Doanh thu = tổng tiền các đơn ĐÃ GIAO (COD: chỉ đơn đã giao mới thu được tiền), tính vào
//   tháng giao hàng (deliveredAt). Đơn chưa có deliveredAt (dữ liệu cũ) lấy ngày cập nhật.
// - Tháng tính theo giờ Việt Nam: đơn giao lúc 6h sáng ngày 1 (giờ VN) thuộc tháng mới, dù
//   theo giờ UTC vẫn là tháng trước.
// - Số đơn, top sản phẩm: theo ngày đặt, trong cùng khoảng thời gian. Top sản phẩm không tính
//   đơn đã hủy.

export const TIMEZONE = 'Asia/Ho_Chi_Minh';
const VN_OFFSET_MS = 7 * 3600 * 1000; // Việt Nam không đổi giờ theo mùa
export const STATS_PERIODS = [3, 6, 12, 24];
export const TOP_PRODUCTS = 5;
export const TOP_COUPONS = 5;

const pad = (n) => String(n).padStart(2, '0');

/** N tháng gần nhất (tính cả tháng hiện tại) theo giờ VN: { keys: ['2026-01', ...], start: Date } */
export function monthRange(months, now = new Date()) {
  const vn = new Date(now.getTime() + VN_OFFSET_MS);
  const y = vn.getUTCFullYear();
  const m = vn.getUTCMonth();
  const keys = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(y, m - i, 1));
    keys.push(`${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`);
  }
  // 00:00 ngày 1 của tháng đầu tiên, giờ VN
  const start = new Date(Date.UTC(y, m - (months - 1), 1) - VN_OFFSET_MS);
  return { keys, start };
}

export async function getDashboardStats({ months = 12, now = new Date() } = {}) {
  const { keys, start } = monthRange(months, now);
  const deliveredDate = { $ifNull: ['$deliveredAt', '$updatedAt'] };

  const [byMonth, byStatus, topProducts, customers, buyers, couponStats] = await Promise.all([
    Order.aggregate([
      { $match: { status: 'delivered' } },
      { $addFields: { _at: deliveredDate } },
      { $match: { _at: { $gte: start, $lte: now } } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m', date: '$_at', timezone: TIMEZONE } },
          revenue: { $sum: '$total' },
          orders: { $sum: 1 },
        },
      },
    ]),
    Order.aggregate([
      { $match: { createdAt: { $gte: start, $lte: now } } },
      { $group: { _id: '$status', n: { $sum: 1 } } },
    ]),
    Order.aggregate([
      { $match: { status: { $ne: 'cancelled' }, createdAt: { $gte: start, $lte: now } } },
      { $unwind: '$items' },
      {
        $group: {
          _id: '$items.product',
          name: { $first: '$items.name' },
          slug: { $first: '$items.slug' },
          image: { $first: '$items.image' },
          quantity: { $sum: '$items.quantity' },
          revenue: { $sum: '$items.lineTotal' },
        },
      },
      { $sort: { quantity: -1, revenue: -1, _id: 1 } },
      { $limit: TOP_PRODUCTS },
    ]),
    User.countDocuments({ role: 'user' }),
    Order.distinct('user', { status: { $ne: 'cancelled' }, createdAt: { $gte: start, $lte: now } }),
    // Mã giảm giá: đơn không hủy đặt trong khoảng thời gian, có dùng mã
    Order.aggregate([
      { $match: { status: { $ne: 'cancelled' }, createdAt: { $gte: start, $lte: now }, 'coupon.code': { $type: 'string' } } },
      {
        $facet: {
          totals: [{ $group: { _id: null, orders: { $sum: 1 }, discount: { $sum: '$discount' }, sales: { $sum: '$total' } } }],
          top: [
            { $group: { _id: '$coupon.code', uses: { $sum: 1 }, discount: { $sum: '$discount' }, sales: { $sum: '$total' } } },
            { $sort: { uses: -1, discount: -1, _id: 1 } },
            { $limit: TOP_COUPONS },
          ],
        },
      },
    ]),
  ]);

  const monthMap = new Map(byMonth.map((r) => [r._id, r]));
  const revenueByMonth = keys.map((month) => ({
    month,
    revenue: monthMap.get(month)?.revenue ?? 0,
    orders: monthMap.get(month)?.orders ?? 0,
  }));
  const revenue = revenueByMonth.reduce((sum, m) => sum + m.revenue, 0);
  const deliveredOrders = revenueByMonth.reduce((sum, m) => sum + m.orders, 0);
  const ordersByStatus = Object.fromEntries(
    Object.keys(ORDER_STATUSES).map((s) => [s, byStatus.find((r) => r._id === s)?.n ?? 0])
  );

  return {
    period: { months, from: start, to: now },
    totals: {
      revenue,
      deliveredOrders,
      orders: Object.values(ordersByStatus).reduce((a, b) => a + b, 0),
      avgOrderValue: deliveredOrders ? Math.round(revenue / deliveredOrders) : 0,
      customers, // tài khoản khách (không tính admin), mọi thời điểm
      buyers: buyers.length, // khách có ít nhất 1 đơn không hủy trong khoảng thời gian
    },
    ordersByStatus,
    revenueByMonth,
    topProducts: topProducts.map(({ _id, ...p }) => ({ productId: _id, ...p })),
    coupons: {
      // Đơn không hủy có dùng mã / tổng đơn không hủy trong khoảng
      orders: couponStats[0].totals[0]?.orders ?? 0,
      eligibleOrders: Object.entries(ordersByStatus).reduce((sum, [s, n]) => (s === 'cancelled' ? sum : sum + n), 0),
      discount: couponStats[0].totals[0]?.discount ?? 0,
      sales: couponStats[0].totals[0]?.sales ?? 0, // tổng tiền khách trả của các đơn dùng mã
      top: couponStats[0].top.map(({ _id, ...c }) => ({ code: _id, ...c })),
    },
  };
}

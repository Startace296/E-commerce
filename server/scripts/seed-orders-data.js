import crypto from 'node:crypto';
import User from '../src/models/auth/User.js';
import Order from '../src/models/order/Order.js';
import Cart from '../src/models/order/Cart.js';
import Product from '../src/models/catalog/Product.js';
import RefreshToken from '../src/models/auth/RefreshToken.js';
import { computeTotals } from '../src/services/order/pricing.js';
import { generateOrderNumber } from '../src/services/order/order.service.js';

// Khách và đơn hàng MẪU để trang tổng quan admin có số liệu (doanh thu theo tháng, top sản phẩm).
// - Khách mẫu có email @sample.cosmetics.local, mật khẩu ngẫu nhiên (không đăng nhập được)
// - Đơn mẫu là đơn "trong quá khứ": KHÔNG trừ tồn kho / cộng số đã bán của sản phẩm hiện tại.
//   Vì vậy chỉ có trạng thái Đã giao / Đã hủy: đơn còn đang xử lý mà bị hủy (bởi admin hay job
//   tự hủy) sẽ HOÀN KHO số hàng chưa từng bị trừ, làm tồn kho tăng sai.
// - Ngẫu nhiên có hạt giống cố định: chạy lại ra cùng dữ liệu (theo ngày chạy)

export const SAMPLE_DOMAIN = 'sample.cosmetics.local';
const SAMPLE_EMAIL = new RegExp(`@${SAMPLE_DOMAIN.replace(/\./g, '\\.')}$`);
const DAY = 24 * 3600 * 1000;

const LAST = ['Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng', 'Vũ', 'Đặng', 'Bùi', 'Đỗ', 'Ngô'];
const MIDDLE = ['Thị', 'Thu', 'Ngọc', 'Minh', 'Thanh', 'Bảo', 'Phương', 'Kim'];
const FIRST = ['Hoa', 'Lan', 'Mai', 'Linh', 'Trang', 'Hương', 'Vy', 'Anh', 'Thảo', 'Ngân', 'Hà', 'My'];
const PLACES = [
  ['TP. Hồ Chí Minh', 'Quận 3', 'Phường Võ Thị Sáu'],
  ['TP. Hồ Chí Minh', 'Quận 7', 'Phường Tân Phong'],
  ['Hà Nội', 'Cầu Giấy', 'Phường Dịch Vọng'],
  ['Hà Nội', 'Đống Đa', 'Phường Láng Hạ'],
  ['Đà Nẵng', 'Hải Châu', 'Phường Thạch Thang'],
  ['Cần Thơ', 'Ninh Kiều', 'Phường An Hòa'],
];

// PRNG có hạt giống (mulberry32): dữ liệu mẫu lặp lại được
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export async function removeSampleOrders() {
  const users = await User.find({ email: SAMPLE_EMAIL }, { _id: 1 }).lean();
  const ids = users.map((u) => u._id);
  const [orders] = await Promise.all([
    Order.deleteMany({ user: { $in: ids } }),
    Cart.deleteMany({ user: { $in: ids } }),
    RefreshToken.deleteMany({ user: { $in: ids } }),
  ]);
  await User.deleteMany({ _id: { $in: ids } });
  return { customers: ids.length, orders: orders.deletedCount };
}

/**
 * Tạo `customers` khách và khoảng `perMonth` đơn mỗi tháng trong `months` tháng gần nhất
 * (tăng dần theo thời gian). Xóa dữ liệu mẫu cũ trước.
 */
export async function seedSampleOrders({ months = 12, customers = 30, perMonth = 14, now = new Date(), seed = 2026 } = {}) {
  await removeSampleOrders();
  const random = rng(seed);
  const pick = (list) => list[Math.floor(random() * list.length)];
  const between = (min, max) => min + Math.floor(random() * (max - min + 1));

  const products = await Product.find({ isActive: true }, { name: 1, slug: 1, images: 1, variants: 1 }).lean();
  if (!products.length) throw new Error('Chưa có sản phẩm: chạy "npm run seed" trước');
  // Sản phẩm "hot" được chọn nhiều hơn để top sản phẩm có thứ hạng rõ
  const weighted = products.flatMap((p, i) => Array(i % 7 === 0 ? 6 : i % 3 === 0 ? 3 : 1).fill(p));

  const people = [];
  for (let i = 1; i <= customers; i++) {
    const name = `${pick(LAST)} ${pick(MIDDLE)} ${pick(FIRST)}`;
    const [province, district, ward] = pick(PLACES);
    people.push({
      name,
      email: `khach${String(i).padStart(2, '0')}@${SAMPLE_DOMAIN}`,
      password: crypto.randomBytes(24).toString('hex'),
      phone: `09${String(between(10000000, 99999999))}`,
      addresses: [{ fullName: name, phone: `09${between(10000000, 99999999)}`, province, district, ward, street: `${between(1, 300)} Đường số ${between(1, 30)}`, isDefault: true }],
    });
  }
  const users = await User.create(people);

  const orders = [];
  for (let back = months - 1; back >= 0; back--) {
    const monthStart = new Date(now.getFullYear(), now.getMonth() - back, 1).getTime();
    // Đơn mẫu mới nhất cách hiện tại ít nhất 3 ngày (đủ thời gian để đã giao xong)
    const monthEnd = Math.min(new Date(now.getFullYear(), now.getMonth() - back + 1, 1).getTime(), now.getTime() - 3 * DAY);
    if (monthEnd <= monthStart) continue;
    // Tăng dần theo thời gian, dao động +-30%
    const count = Math.max(2, Math.round(perMonth * (0.55 + (0.9 * (months - back)) / months) * (0.7 + random() * 0.6)));
    for (let k = 0; k < count; k++) {
      const createdAt = new Date(monthStart + random() * (monthEnd - monthStart));
      const user = pick(users);
      const lines = new Map();
      for (let j = between(1, 3); j > 0; j--) {
        const p = pick(weighted);
        const v = pick(p.variants);
        const key = String(v._id);
        const prev = lines.get(key);
        lines.set(key, {
          product: p._id,
          variant: v._id,
          name: p.name,
          slug: p.slug,
          variantName: v.name,
          sku: v.sku,
          image: p.images?.[0]?.url ?? null,
          price: v.price,
          quantity: (prev?.quantity ?? 0) + between(1, 2),
        });
      }
      const items = [...lines.values()].map((l) => ({ ...l, lineTotal: l.price * l.quantity }));
      const totals = computeTotals(items.reduce((s, l) => s + l.lineTotal, 0));

      // Phần lớn đã giao, ~12% bị hủy
      const status = random() < 0.12 ? 'cancelled' : 'delivered';

      const at = (days) => new Date(Math.min(createdAt.getTime() + days * DAY, now.getTime()));
      const history = [{ status: 'pending', at: createdAt, note: 'Đặt hàng thành công', by: 'customer' }];
      if (['confirmed', 'shipping', 'delivered'].includes(status)) history.push({ status: 'confirmed', at: at(0.3), by: 'admin' });
      if (['shipping', 'delivered'].includes(status)) history.push({ status: 'shipping', at: at(1), by: 'admin' });
      if (status === 'delivered') history.push({ status: 'delivered', at: at(between(2, 4)), by: 'admin' });
      if (status === 'cancelled') history.push({ status: 'cancelled', at: at(0.5), note: 'Khách đổi ý', by: 'customer' });
      const a = user.addresses[0];

      orders.push({
        orderNumber: generateOrderNumber(createdAt),
        user: user._id,
        items,
        shippingAddress: { fullName: a.fullName, phone: a.phone, province: a.province, district: a.district, ward: a.ward, street: a.street },
        paymentMethod: 'cod',
        ...totals,
        status,
        statusHistory: history,
        deliveredAt: status === 'delivered' ? history.at(-1).at : null,
        cancelledAt: status === 'cancelled' ? history.at(-1).at : null,
        cancelReason: status === 'cancelled' ? 'Khách đổi ý' : '',
        cancelledBy: status === 'cancelled' ? 'customer' : null,
        createdAt,
        updatedAt: history.at(-1).at,
      });
    }
  }
  // timestamps: false để giữ createdAt / updatedAt trong quá khứ
  await Order.insertMany(orders, { timestamps: false });
  return { customers: users.length, orders: orders.length };
}

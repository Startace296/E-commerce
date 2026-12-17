import crypto from 'node:crypto';
import Cart from '../../models/order/Cart.js';
import Order, { CANCELLABLE_STATUSES, ORDER_STATUSES, ORDER_TRANSITIONS } from '../../models/order/Order.js';
import Product from '../../models/catalog/Product.js';
import AppError from '../../utils/AppError.js';
import { escapeRegex } from '../../utils/slugify.js';
import { formatVnd } from '../../utils/format.js';
import { runInTransaction, supportsTransactions } from '../../utils/transaction.js';
import { computeTotals } from './pricing.js';
import { getAddressSnapshot, saveAddressIfNew } from '../auth/account.service.js';
import { checkCoupon, claimCouponUse, releaseCouponUse } from './coupon.service.js';
import { paymentDeadline, refundOrderPayment } from '../payment/payment.service.js';
import { logger } from '../../utils/logger.js';
import { reportError } from '../../utils/monitoring.js';

const NOT_FOUND = 'Không tìm thấy đơn hàng';

// Đặt / hủy / đổi trạng thái đơn chạy theo 1 trong 2 cách:
// - MongoDB hỗ trợ transaction (replica set, Atlas): mọi bước trong 1 transaction, lỗi ở đâu
//   thì toàn bộ bị hủy, không cần tự hoàn kho.
// - Không hỗ trợ (MongoDB standalone ở máy dev): mỗi bước tự an toàn (lệnh có điều kiện), lỗi
//   giữa chừng thì tự hoàn kho và trả món về giỏ.
// Hàm nhận `session` (null khi không dùng transaction) và truyền cho mọi lệnh DB.

// Bỏ các ký tự dễ nhầm (0/O, 1/I/L) để khách đọc mã qua điện thoại không nhầm
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export function generateOrderNumber(date = new Date()) {
  const ymd = date.toISOString().slice(2, 10).replace(/-/g, '');
  const rand = Array.from(crypto.randomBytes(6), (b) => ALPHABET[b % ALPHABET.length]).join('');
  return `DH${ymd}${rand}`;
}

// Trừ kho có điều kiện trong MỘT lệnh: chỉ trừ khi biến thể còn đủ hàng. Hai khách cùng mua
// món cuối thì chỉ một lệnh khớp điều kiện, lệnh kia không sửa gì (modifiedCount = 0).
async function takeStock(line, session) {
  const r = await Product.updateOne(
    {
      _id: line.product,
      isActive: true,
      variants: { $elemMatch: { _id: line.variant, stock: { $gte: line.quantity } } },
    },
    { $inc: { 'variants.$.stock': -line.quantity, totalStock: -line.quantity, soldCount: line.quantity } },
    { session }
  );
  return r.modifiedCount === 1;
}

// Hoàn kho (đặt hàng thất bại giữa chừng, hoặc hủy đơn). Biến thể đã bị xóa thì bỏ qua.
async function returnStock(lines, session) {
  for (const line of lines) {
    await Product.updateOne(
      { _id: line.product, 'variants._id': line.variant },
      { $inc: { 'variants.$.stock': line.quantity, totalStock: line.quantity, soldCount: -line.quantity } },
      { session }
    );
  }
  // soldCount không âm (sản phẩm có thể đã được admin sửa giữa chừng)
  const ids = [...new Set(lines.map((l) => String(l.product)))];
  await Product.updateMany({ _id: { $in: ids }, soldCount: { $lt: 0 } }, { $set: { soldCount: 0 } }, { session });
}

// Lấy giỏ ra và làm trống trong MỘT lệnh: bấm "Đặt hàng" 2 lần (hoặc 2 tab) thì request sau
// thấy giỏ trống, không tạo 2 đơn. $inc __v để request sửa giỏ đang dở dang phải đọc lại
// (Cart dùng optimisticConcurrency), không ghi đè giỏ vừa bị lấy.
function claimCart(userId, session) {
  return Cart.findOneAndUpdate(
    { user: userId, 'items.0': { $exists: true } },
    { $set: { items: [] }, $inc: { __v: 1 } },
    { returnDocument: 'before', session }
  );
}

// (Không transaction) đặt hàng thất bại -> trả các món về giỏ, gộp với món khách vừa thêm
async function restoreCart(userId, claimed) {
  const cart = await Cart.findOne({ user: userId });
  if (!cart) return;
  for (const item of claimed.items) {
    const line = cart.items.find((i) => i.product.equals(item.product) && i.variant.equals(item.variant));
    if (line) line.quantity = Math.max(line.quantity, item.quantity);
    else cart.items.push({ product: item.product, variant: item.variant, quantity: item.quantity });
  }
  await cart.save().catch((err) => reportError(err, 'Không trả được món về giỏ sau khi đặt hàng lỗi', { area: 'order' })); // không để lỗi khôi phục che mất lỗi đặt hàng thật
}

// Gộp các dòng cùng biến thể (phòng trường hợp giỏ có dòng trùng)
function mergeLines(items) {
  const map = new Map();
  for (const i of items) {
    const key = `${i.product}:${i.variant}`;
    const prev = map.get(key);
    map.set(key, { product: i.product, variant: i.variant, quantity: (prev?.quantity ?? 0) + i.quantity });
  }
  return [...map.values()];
}

// Ghép dòng giỏ với dữ liệu sản phẩm HIỆN TẠI trong DB -> dòng đơn hàng (giá lấy từ DB, không
// tin bất cứ giá nào client gửi lên). Trả về lỗi cho từng dòng không đặt được.
async function buildOrderItems(cartItems, session) {
  const merged = mergeLines(cartItems);
  const products = await Product.find({ _id: { $in: merged.map((l) => l.product) } })
    .session(session)
    .lean();
  const byId = new Map(products.map((p) => [String(p._id), p]));
  const items = [];
  const problems = [];

  for (const line of merged) {
    const product = byId.get(String(line.product));
    const variant = product?.isActive ? product.variants.find((v) => v._id.equals(line.variant)) : null;
    const label = variant ? `${product.name} (${variant.name})` : product?.name || 'Một sản phẩm';
    if (!variant) problems.push(`${label} đã ngừng bán`);
    else if (variant.stock < line.quantity) {
      problems.push(variant.stock > 0 ? `${label} chỉ còn ${variant.stock} sản phẩm` : `${label} đã hết hàng`);
    } else {
      items.push({
        product: product._id,
        variant: variant._id,
        name: product.name,
        slug: product.slug,
        variantName: variant.name,
        sku: variant.sku,
        image: product.images?.[0]?.url ?? null,
        price: variant.price,
        quantity: line.quantity,
        lineTotal: variant.price * line.quantity,
      });
    }
  }
  return { items, problems };
}

async function createOrderDoc(doc, session) {
  // Trong transaction, lỗi trùng mã làm hủy cả transaction nên chỉ thử 1 lần (xác suất trùng
  // ~1/900 triệu mỗi ngày, khách bấm đặt lại là được). Không transaction thì thử lại tối đa 5 lần.
  const attempts = session ? 1 : 5;
  for (let attempt = 1; ; attempt++) {
    try {
      const [order] = await Order.create([{ ...doc, orderNumber: generateOrderNumber() }], { session });
      return order;
    } catch (err) {
      const dupNumber = err?.code === 11000 && err?.keyPattern?.orderNumber;
      if (!dupNumber || attempt >= attempts) throw err;
    }
  }
}

// Các bước đặt hàng. ctx ghi lại giỏ đã lấy và các món đã trừ kho (để hoàn lại khi không có
// transaction). Chạy lại được từ đầu (transaction có thể tự chạy lại khi gặp xung đột).
async function orderSteps(userId, data, shippingAddress, session, ctx) {
  ctx.claimed = await claimCart(userId, session);
  if (!ctx.claimed) throw new AppError('Giỏ hàng đang trống', 400);

  const { items, problems } = await buildOrderItems(ctx.claimed.items, session);
  if (problems.length) {
    throw new AppError(`Không đặt được hàng: ${problems.join('; ')}`, 409, { cart: problems });
  }

  const subtotal = items.reduce((sum, i) => sum + i.lineTotal, 0);
  // Mã giảm giá: kiểm tra lại ở server (không tin số giảm client gửi), giữ một lượt dùng
  let coupon = null;
  let discount = 0;
  if (data.couponCode) {
    const checked = await checkCoupon(data.couponCode, { userId, subtotal, session });
    await claimCouponUse(checked.coupon._id, session);
    ctx.couponCode = checked.coupon.code;
    coupon = { code: checked.coupon.code, type: checked.coupon.type, value: checked.coupon.value };
    discount = checked.discount;
  }

  const totals = computeTotals(subtotal, discount);
  if (data.expectedTotal !== undefined && data.expectedTotal !== totals.total) {
    throw new AppError(
      `Giá sản phẩm vừa thay đổi, tổng tiền mới là ${formatVnd(totals.total)}. Vui lòng kiểm tra lại giỏ hàng.`,
      409,
      { total: totals.total }
    );
  }

  for (const item of items) {
    if (!(await takeStock(item, session))) {
      throw new AppError(`${item.name} (${item.variantName}) vừa hết hàng hoặc không còn đủ số lượng`, 409);
    }
    ctx.taken.push(item);
  }

  return createOrderDoc(
    {
      user: userId,
      items,
      shippingAddress,
      note: data.note,
      paymentMethod: data.paymentMethod,
      // Thanh toán online: giữ hàng tới hạn thanh toán, quá hạn thì đơn tự hủy và hoàn kho
      payment: { status: 'unpaid', expiresAt: data.paymentMethod === 'momo' ? paymentDeadline() : null },
      subtotal: totals.subtotal,
      coupon,
      discount: totals.discount,
      shippingFee: totals.shippingFee,
      total: totals.total,
      status: 'pending',
      statusHistory: [
        {
          status: 'pending',
          note: data.paymentMethod === 'momo' ? 'Đặt hàng thành công, chờ thanh toán MoMo' : 'Đặt hàng thành công',
          by: 'customer',
        },
      ],
    },
    session
  );
}

/**
 * Đặt hàng từ giỏ hàng của user.
 * 1. Lấy giỏ ra (làm trống) trong một lệnh  2. Lấy giá, kiểm tra tồn kho từ DB
 * 3. Trừ kho từng món (có điều kiện)        4. Lưu đơn với giá tại thời điểm mua
 */
export async function placeOrder(userId, data) {
  const shippingAddress = data.addressId ? await getAddressSnapshot(userId, data.addressId) : data.address;

  let order;
  if (await supportsTransactions()) {
    order = await runInTransaction((session) =>
      orderSteps(userId, data, shippingAddress, session, { claimed: null, taken: [], couponCode: null })
    );
  } else {
    const ctx = { claimed: null, taken: [], couponCode: null };
    try {
      order = await orderSteps(userId, data, shippingAddress, null, ctx);
    } catch (err) {
      await returnStock(ctx.taken, null);
      if (ctx.couponCode) {
        await releaseCouponUse(ctx.couponCode, null).catch((e) =>
          reportError(e, 'Không trả được lượt mã giảm giá sau khi đặt hàng lỗi', { area: 'order', coupon: ctx.couponCode })
        );
      }
      if (ctx.claimed) await restoreCart(userId, ctx.claimed);
      throw err;
    }
  }

  if (data.saveAddress && data.address) {
    await saveAddressIfNew(userId, data.address).catch((err) =>
      logger.warn({ orderNumber: order.orderNumber, reason: err.message }, 'Không lưu được địa chỉ mới vào sổ')
    );
  }
  return order;
}

/**
 * Đổi trạng thái có điều kiện trong một lệnh: chỉ đổi khi trạng thái hiện tại nằm trong `from`.
 * Hai người bấm cùng lúc (vd. khách hủy đúng lúc admin xác nhận) thì chỉ một người thành công.
 * Chuyển sang "Đã hủy" thì hoàn kho trong cùng transaction (nếu có).
 * @returns đơn sau khi đổi, hoặc null nếu không khớp (không tồn tại / sai trạng thái)
 */
async function transition(filter, to, { from, note = '', by, reason = '' }) {
  const now = new Date();
  const update = {
    $set: {
      status: to,
      ...(to === 'cancelled' && { cancelledAt: now, cancelReason: reason, cancelledBy: by }),
      // Giao thành công: COD thu tiền lúc giao; MoMo đã thanh toán từ trước
      ...(to === 'delivered' && { deliveredAt: now, 'payment.status': 'paid' }),
    },
    $push: { statusHistory: { status: to, at: now, note, by } },
  };
  const run = async (session) => {
    const order = await Order.findOneAndUpdate({ ...filter, status: { $in: from } }, update, {
      returnDocument: 'after',
      session,
    });
    if (order && to === 'cancelled') {
      await returnStock(order.items, session);
      if (order.coupon?.code) await releaseCouponUse(order.coupon.code, session);
    }
    return order;
  };
  const order = (await supportsTransactions()) ? await runInTransaction(run) : await run(null);
  // Đơn đã thanh toán MoMo bị hủy -> hoàn tiền (gọi MoMo sau khi DB đã xong, ngoài transaction)
  if (order && to === 'cancelled' && order.paymentMethod === 'momo' && order.payment?.status === 'paid') {
    return refundOrderPayment(order, reason || note);
  }
  return order;
}

async function failTransition(filter, to) {
  const existing = await Order.findOne(filter, { status: 1, paymentMethod: 1, payment: 1 }).lean();
  if (!existing) throw new AppError(NOT_FOUND, 404);
  const current = ORDER_STATUSES[existing.status];
  if (to !== 'cancelled' && existing.status === 'pending' && !isPaidOrCod(existing)) {
    throw new AppError('Đơn chưa được thanh toán qua MoMo, chưa thể xác nhận hoặc giao hàng', 409);
  }
  if (to === 'cancelled') throw new AppError(`Không thể hủy đơn đang ở trạng thái "${current}"`, 409);
  throw new AppError(`Không thể chuyển đơn từ "${current}" sang "${ORDER_STATUSES[to]}"`, 409);
}

// Đơn MoMo phải thanh toán xong mới được xác nhận / giao
const isPaidOrCod = (o) => o.paymentMethod !== 'momo' || o.payment?.status === 'paid';
const PAID_OR_COD = { $or: [{ paymentMethod: { $ne: 'momo' } }, { 'payment.status': 'paid' }] };

const normalizeNumber = (orderNumber) => String(orderNumber).toUpperCase();
const ownFilter = (userId, orderNumber) => ({ user: userId, orderNumber: normalizeNumber(orderNumber) });

const summarize = (o) => ({
  _id: o._id,
  orderNumber: o.orderNumber,
  status: o.status,
  total: o.total,
  paymentMethod: o.paymentMethod ?? 'cod',
  paymentStatus: o.payment?.status ?? 'unpaid',
  createdAt: o.createdAt,
  itemCount: o.items.reduce((sum, i) => sum + i.quantity, 0),
  preview: o.items.slice(0, 3).map(({ name, variantName, image, quantity }) => ({ name, variantName, image, quantity })),
  moreItems: Math.max(0, o.items.length - 3),
});

export async function listOrders(userId, { page = 1, limit = 10 } = {}) {
  const filter = { user: userId };
  const [orders, total] = await Promise.all([
    Order.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Order.countDocuments(filter),
  ]);
  return { items: orders.map(summarize), page, limit, total, totalPages: Math.ceil(total / limit) };
}

export async function getOrder(userId, orderNumber) {
  const order = await Order.findOne(ownFilter(userId, orderNumber));
  if (!order) throw new AppError(NOT_FOUND, 404);
  return order;
}

/** Khách hủy đơn (chỉ khi còn "Chờ xác nhận") và hoàn kho. Bấm hủy 2 lần cũng chỉ hoàn kho 1 lần. */
export async function cancelOrder(userId, orderNumber, { reason = '' } = {}) {
  const filter = ownFilter(userId, orderNumber);
  const order = await transition(filter, 'cancelled', {
    from: CANCELLABLE_STATUSES,
    note: reason || 'Khách hủy đơn',
    reason,
    by: 'customer',
  });
  if (!order) await failTransition(filter, 'cancelled');
  return order;
}

/** Admin: danh sách đơn, lọc theo trạng thái, tìm theo mã đơn / tên / SĐT người nhận / email */
export async function adminListOrders({ page = 1, limit = 20, status, q } = {}) {
  const filter = {};
  if (status && ORDER_STATUSES[status]) filter.status = status;
  if (q) {
    const term = escapeRegex(q.trim());
    const or = [
      { orderNumber: { $regex: `^${term.toUpperCase()}` } },
      { 'shippingAddress.fullName': { $regex: term, $options: 'i' } },
      { 'shippingAddress.phone': { $regex: term.replace(/\s+/g, '') } },
    ];
    const users = await Order.db.model('User').find({ email: { $regex: term, $options: 'i' } }, { _id: 1 }).limit(50).lean();
    if (users.length) or.push({ user: { $in: users.map((u) => u._id) } });
    filter.$or = or;
  }

  const [orders, total, counts] = await Promise.all([
    Order.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('user', 'name email')
      .lean(),
    Order.countDocuments(filter),
    Order.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
  ]);
  return {
    items: orders.map((o) => ({
      ...summarize(o),
      customer: o.user ? { name: o.user.name, email: o.user.email } : null,
      recipient: { fullName: o.shippingAddress.fullName, phone: o.shippingAddress.phone },
    })),
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
    // Số đơn theo từng trạng thái (cho các tab lọc), không phụ thuộc bộ lọc đang chọn
    counts: Object.fromEntries(Object.keys(ORDER_STATUSES).map((s) => [s, counts.find((c) => c._id === s)?.n ?? 0])),
  };
}

export async function adminGetOrder(orderNumber) {
  const order = await Order.findOne({ orderNumber: normalizeNumber(orderNumber) }).populate('user', 'name email phone');
  if (!order) throw new AppError(NOT_FOUND, 404);
  return order;
}

/** Admin đổi trạng thái theo ORDER_TRANSITIONS; hủy thì hoàn kho. */
export async function adminUpdateStatus(orderNumber, { status, note = '' }) {
  const filter = { orderNumber: normalizeNumber(orderNumber) };
  const from = Object.keys(ORDER_TRANSITIONS).filter((s) => ORDER_TRANSITIONS[s].includes(status));
  // Trừ hủy, mọi bước tiếp theo của đơn MoMo cần đã thanh toán (điều kiện nằm trong cùng lệnh cập nhật)
  const order = await transition(status === 'cancelled' ? filter : { ...filter, ...PAID_OR_COD }, status, {
    from,
    note: note || (status === 'cancelled' ? 'Cửa hàng hủy đơn' : ''),
    reason: status === 'cancelled' ? note : '',
    by: 'admin',
  });
  if (!order) await failTransition(filter, status);
  return Order.findById(order._id).populate('user', 'name email phone');
}

/** Số đơn đang chờ xác nhận (trang tổng quan admin) */
export const countPendingOrders = () => Order.countDocuments({ status: 'pending' });

export const AUTO_CANCEL_BATCH = 100;

async function tryCancel(filter, reason) {
  try {
    return await transition(filter, 'cancelled', { from: ['pending'], note: reason, reason, by: 'system' });
  } catch (err) {
    reportError(err, 'Không tự hủy được đơn', { area: 'order-auto-cancel', orderId: String(filter._id) });
    return null;
  }
}

/**
 * Hủy các đơn "Chờ xác nhận" tạo trước (now - afterHours) và hoàn kho. Mỗi đơn hủy riêng,
 * có điều kiện: admin vừa xác nhận đúng lúc đó thì đơn đó được giữ nguyên.
 * Một đơn lỗi thì báo lỗi rồi làm tiếp các đơn còn lại (lần chạy sau thử lại đơn đó).
 * @returns danh sách đơn đã hủy (để gửi email, báo trang khách)
 */
export async function autoCancelStaleOrders({ afterHours, now = new Date(), batch = AUTO_CANCEL_BATCH }) {
  const cutoff = new Date(now.getTime() - afterHours * 3600 * 1000);
  const stale = await Order.find({ status: 'pending', createdAt: { $lte: cutoff } }, { _id: 1 })
    .sort({ createdAt: 1 })
    .limit(batch)
    .lean();
  const cancelled = [];
  for (const { _id } of stale) {
    const reason = `Tự động hủy do quá ${afterHours} giờ chưa được xác nhận`;
    const order = await tryCancel({ _id }, reason);
    if (order) cancelled.push(order);
  }

  // Đơn MoMo quá hạn thanh toán. Điều kiện "chưa thanh toán" nằm trong lệnh hủy: tiền vừa về
  // đúng lúc đó thì đơn được giữ.
  const unpaid = await Order.find(
    { status: 'pending', paymentMethod: 'momo', 'payment.status': 'unpaid', 'payment.expiresAt': { $lte: now } },
    { _id: 1 }
  )
    .sort({ createdAt: 1 })
    .limit(batch)
    .lean();
  for (const { _id } of unpaid) {
    const reason = 'Tự động hủy do quá hạn thanh toán MoMo';
    const order = await tryCancel({ _id, 'payment.status': 'unpaid' }, reason);
    if (order) cancelled.push(order);
  }
  return cancelled;
}

export const isValidOrderNumber = (v) => typeof v === 'string' && /^DH\d{6}[A-Z0-9]{6}$/i.test(v);

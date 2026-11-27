import crypto from 'node:crypto';
import Cart from '../models/Cart.js';
import Order, { CANCELLABLE_STATUSES, ORDER_STATUSES } from '../models/Order.js';
import Product from '../models/Product.js';
import AppError from '../utils/AppError.js';
import { formatVnd } from '../utils/format.js';
import { computeTotals } from './pricing.js';
import { getAddressSnapshot, saveAddressIfNew } from './account.service.js';

const NOT_FOUND = 'Không tìm thấy đơn hàng';

// ---------- Mã đơn ----------

// Bỏ các ký tự dễ nhầm (0/O, 1/I/L) để khách đọc mã qua điện thoại không nhầm
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export function generateOrderNumber(date = new Date()) {
  const ymd = date.toISOString().slice(2, 10).replace(/-/g, '');
  const rand = Array.from(crypto.randomBytes(6), (b) => ALPHABET[b % ALPHABET.length]).join('');
  return `DH${ymd}${rand}`;
}

// ---------- Kho ----------

// Trừ kho có điều kiện trong MỘT lệnh: chỉ trừ khi biến thể còn đủ hàng. Hai khách cùng mua
// món cuối thì chỉ một lệnh khớp điều kiện, lệnh kia không sửa gì (modifiedCount = 0).
async function takeStock(line) {
  const r = await Product.updateOne(
    {
      _id: line.product,
      isActive: true,
      variants: { $elemMatch: { _id: line.variant, stock: { $gte: line.quantity } } },
    },
    { $inc: { 'variants.$.stock': -line.quantity, totalStock: -line.quantity, soldCount: line.quantity } }
  );
  return r.modifiedCount === 1;
}

// Hoàn kho (đặt hàng thất bại giữa chừng, hoặc hủy đơn). Biến thể đã bị xóa thì bỏ qua.
async function returnStock(lines) {
  for (const line of lines) {
    await Product.updateOne(
      { _id: line.product, 'variants._id': line.variant },
      { $inc: { 'variants.$.stock': line.quantity, totalStock: line.quantity, soldCount: -line.quantity } }
    );
  }
  // soldCount không âm (sản phẩm có thể đã được admin sửa giữa chừng)
  const ids = [...new Set(lines.map((l) => String(l.product)))];
  await Product.updateMany({ _id: { $in: ids }, soldCount: { $lt: 0 } }, { $set: { soldCount: 0 } });
}

// ---------- Giỏ hàng ----------

// Lấy giỏ ra và làm trống trong MỘT lệnh: bấm "Đặt hàng" 2 lần (hoặc 2 tab) thì request sau
// thấy giỏ trống, không tạo 2 đơn. $inc __v để request sửa giỏ đang dở dang phải đọc lại
// (Cart dùng optimisticConcurrency), không ghi đè giỏ vừa bị lấy.
function claimCart(userId) {
  return Cart.findOneAndUpdate(
    { user: userId, 'items.0': { $exists: true } },
    { $set: { items: [] }, $inc: { __v: 1 } },
    { returnDocument: 'before' }
  );
}

// Đặt hàng thất bại -> trả các món về giỏ (gộp với món khách vừa thêm trong lúc chờ, nếu có)
async function restoreCart(userId, claimed) {
  const cart = await Cart.findOne({ user: userId });
  if (!cart) return;
  for (const item of claimed.items) {
    const line = cart.items.find((i) => i.product.equals(item.product) && i.variant.equals(item.variant));
    if (line) line.quantity = Math.max(line.quantity, item.quantity);
    else cart.items.push({ product: item.product, variant: item.variant, quantity: item.quantity });
  }
  await cart.save().catch(() => {}); // không để lỗi khôi phục che mất lỗi đặt hàng thật
}

// ---------- Đặt hàng ----------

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
async function buildOrderItems(cartItems) {
  const merged = mergeLines(cartItems);
  const products = await Product.find({ _id: { $in: merged.map((l) => l.product) } }).lean();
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

async function createWithUniqueNumber(doc) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await Order.create({ ...doc, orderNumber: generateOrderNumber() });
    } catch (err) {
      const dupNumber = err?.code === 11000 && err?.keyPattern?.orderNumber;
      if (!dupNumber || attempt >= 5) throw err;
    }
  }
}

/**
 * Đặt hàng từ giỏ hàng của user.
 * 1. Lấy giỏ ra (làm trống) trong một lệnh  2. Lấy giá, kiểm tra tồn kho từ DB
 * 3. Trừ kho từng món (có điều kiện)        4. Lưu đơn với giá tại thời điểm mua
 * Lỗi ở bất kỳ bước nào sau bước 1: hoàn kho các món đã trừ và trả các món về giỏ.
 * Không dùng transaction: MongoDB standalone (Docker ở máy dev) không hỗ trợ.
 */
export async function placeOrder(userId, data) {
  const shippingAddress = data.addressId ? await getAddressSnapshot(userId, data.addressId) : data.address;

  const claimed = await claimCart(userId);
  if (!claimed) throw new AppError('Giỏ hàng đang trống', 400);

  const taken = [];
  try {
    const { items, problems } = await buildOrderItems(claimed.items);
    if (problems.length) {
      throw new AppError(`Không đặt được hàng: ${problems.join('; ')}`, 409, { cart: problems });
    }

    const totals = computeTotals(items.reduce((sum, i) => sum + i.lineTotal, 0));
    if (data.expectedTotal !== undefined && data.expectedTotal !== totals.total) {
      throw new AppError(
        `Giá sản phẩm vừa thay đổi, tổng tiền mới là ${formatVnd(totals.total)}. Vui lòng kiểm tra lại giỏ hàng.`,
        409,
        { total: totals.total }
      );
    }

    for (const item of items) {
      if (!(await takeStock(item))) {
        throw new AppError(`${item.name} (${item.variantName}) vừa hết hàng hoặc không còn đủ số lượng`, 409);
      }
      taken.push(item);
    }

    const order = await createWithUniqueNumber({
      user: userId,
      items,
      shippingAddress,
      note: data.note,
      paymentMethod: data.paymentMethod,
      subtotal: totals.subtotal,
      shippingFee: totals.shippingFee,
      total: totals.total,
      status: 'pending',
      statusHistory: [{ status: 'pending', note: 'Đặt hàng thành công' }],
    });

    if (data.saveAddress && data.address) await saveAddressIfNew(userId, data.address).catch(() => {});
    return order;
  } catch (err) {
    await returnStock(taken);
    await restoreCart(userId, claimed);
    throw err;
  }
}

// ---------- Xem, hủy ----------

const idFilter = (userId, orderNumber) => ({ user: userId, orderNumber: String(orderNumber).toUpperCase() });

export async function listOrders(userId, { page = 1, limit = 10 } = {}) {
  const filter = { user: userId };
  const [orders, total] = await Promise.all([
    Order.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Order.countDocuments(filter),
  ]);
  const items = orders.map((o) => ({
    _id: o._id,
    orderNumber: o.orderNumber,
    status: o.status,
    total: o.total,
    createdAt: o.createdAt,
    itemCount: o.items.reduce((sum, i) => sum + i.quantity, 0),
    preview: o.items.slice(0, 3).map(({ name, variantName, image, quantity }) => ({ name, variantName, image, quantity })),
    moreItems: Math.max(0, o.items.length - 3),
  }));
  return { items, page, limit, total, totalPages: Math.ceil(total / limit) };
}

export async function getOrder(userId, orderNumber) {
  const order = await Order.findOne(idFilter(userId, orderNumber));
  if (!order) throw new AppError(NOT_FOUND, 404);
  return order;
}

/**
 * Khách hủy đơn (chỉ khi còn "Chờ xác nhận") và hoàn kho.
 * Chuyển trạng thái có điều kiện trong một lệnh: bấm hủy 2 lần cũng chỉ hoàn kho 1 lần.
 */
export async function cancelOrder(userId, orderNumber, { reason = '' } = {}) {
  const now = new Date();
  const order = await Order.findOneAndUpdate(
    { ...idFilter(userId, orderNumber), status: { $in: CANCELLABLE_STATUSES } },
    {
      $set: { status: 'cancelled', cancelledAt: now, cancelReason: reason },
      $push: { statusHistory: { status: 'cancelled', at: now, note: reason || 'Khách hủy đơn' } },
    },
    { returnDocument: 'after' }
  );
  if (!order) {
    const existing = await Order.findOne(idFilter(userId, orderNumber), { status: 1 }).lean();
    if (!existing) throw new AppError(NOT_FOUND, 404);
    throw new AppError(`Không thể hủy đơn đang ở trạng thái "${ORDER_STATUSES[existing.status]}"`, 409);
  }
  await returnStock(order.items);
  return order;
}

export const isValidOrderNumber = (v) => typeof v === 'string' && /^DH\d{6}[A-Z0-9]{6}$/i.test(v);

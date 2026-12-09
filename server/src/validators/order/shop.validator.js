import mongoose from 'mongoose';
import { MAX_CART_LINES, MAX_LINE_QUANTITY } from '../../models/order/Cart.js';
import { ORDER_STATUSES, PAYMENT_METHODS } from '../../models/order/Order.js';
import { validateAddressFields } from '../auth/account.validator.js';
import { isMethodEnabled } from '../../services/payment/payment.service.js';

// Validator thuần cho giỏ hàng và đặt hàng.

const str = (v) => (typeof v === 'string' ? v.trim() : '');
const isId = (v) => typeof v === 'string' && mongoose.isValidObjectId(v);

function checkQuantity(value) {
  if (!Number.isInteger(value)) return 'Số lượng phải là số nguyên';
  if (value < 1) return 'Số lượng tối thiểu là 1';
  if (value > MAX_LINE_QUANTITY) return `Tối đa ${MAX_LINE_QUANTITY} sản phẩm mỗi loại`;
  return null;
}

// POST /api/cart/items { productId, variantId, quantity? }
export function validateCartAdd(body = {}) {
  const errors = {};
  if (!isId(body.productId)) errors.productId = 'Sản phẩm không hợp lệ';
  if (!isId(body.variantId)) errors.variantId = 'Phân loại không hợp lệ';
  const quantity = body.quantity === undefined ? 1 : body.quantity;
  const qErr = checkQuantity(quantity);
  if (qErr) errors.quantity = qErr;
  return { errors, data: { productId: body.productId, variantId: body.variantId, quantity } };
}

// PATCH /api/cart/items/:itemId { quantity }
export function validateCartQuantity(body = {}) {
  const errors = {};
  const qErr = checkQuantity(body.quantity);
  if (qErr) errors.quantity = qErr;
  return { errors, data: { quantity: body.quantity } };
}

/**
 * POST /api/orders
 * { addressId } (địa chỉ trong sổ) HOẶC { address: {...}, saveAddress? } (địa chỉ mới),
 * note?, paymentMethod ("cod" | "momo"), couponCode?, expectedTotal? (tổng tiền khách thấy lúc bấm đặt hàng)
 */
export function validateCheckout(body = {}) {
  const errors = {};
  const data = { note: '', paymentMethod: 'cod', saveAddress: body.saveAddress === true };

  if (body.addressId !== undefined && body.addressId !== null && body.addressId !== '') {
    if (!isId(body.addressId)) errors.addressId = 'Địa chỉ không hợp lệ';
    data.addressId = body.addressId;
  } else if (body.address && typeof body.address === 'object') {
    const r = validateAddressFields(body.address, 'address.');
    Object.assign(errors, r.errors);
    data.address = r.data;
  } else {
    errors.address = 'Vui lòng chọn hoặc nhập địa chỉ giao hàng';
  }

  const note = str(body.note);
  if (note.length > 500) errors.note = 'Ghi chú tối đa 500 ký tự';
  data.note = note;

  const method = body.paymentMethod ?? 'cod';
  if (!Object.hasOwn(PAYMENT_METHODS, method)) errors.paymentMethod = 'Phương thức thanh toán không hỗ trợ';
  else if (!isMethodEnabled(method)) errors.paymentMethod = 'Phương thức thanh toán này đang tạm tắt';
  data.paymentMethod = method;

  if (body.couponCode !== undefined && body.couponCode !== null && body.couponCode !== '') {
    const code = str(body.couponCode).toUpperCase();
    if (!/^[A-Z0-9_-]{1,30}$/.test(code)) errors.couponCode = 'Mã giảm giá không hợp lệ';
    data.couponCode = code;
  }

  if (body.expectedTotal !== undefined) {
    if (!Number.isInteger(body.expectedTotal) || body.expectedTotal < 0) errors.expectedTotal = 'Tổng tiền không hợp lệ';
    else data.expectedTotal = body.expectedTotal;
  }
  return { errors, data };
}

// POST /api/orders/:orderNumber/cancel { reason? }
export function validateCancel(body = {}) {
  const reason = str(body?.reason);
  return reason.length > 300 ? { errors: { reason: 'Lý do tối đa 300 ký tự' }, data: {} } : { errors: {}, data: { reason } };
}

// ---------- Admin: đơn hàng ----------

// PATCH /api/admin/orders/:orderNumber/status { status, note? }
export function validateOrderStatus(body = {}) {
  const errors = {};
  const status = body.status;
  if (typeof status !== 'string' || !Object.hasOwn(ORDER_STATUSES, status) || status === 'pending') {
    errors.status = 'Trạng thái không hợp lệ';
  }
  const note = str(body.note);
  if (note.length > 300) errors.note = 'Ghi chú tối đa 300 ký tự';
  return { errors, data: { status, note } };
}

// GET /api/admin/orders?status=&q=&page=&limit= : giá trị lạ -> mặc định (không lỗi)
export function parseAdminOrderQuery(query = {}) {
  const int = (v, def, max) => {
    const n = Number.parseInt(v, 10);
    return Number.isFinite(n) && n > 0 ? Math.min(n, max) : def;
  };
  return {
    page: int(query.page, 1, 10_000),
    limit: int(query.limit, 20, 100),
    status: typeof query.status === 'string' && Object.hasOwn(ORDER_STATUSES, query.status) ? query.status : null,
    q: typeof query.q === 'string' ? query.q.trim().slice(0, 100) : '',
  };
}

// ---------- Giỏ hàng của khách chưa đăng nhập (lưu ở trình duyệt) ----------

/**
 * POST /api/cart/preview, /api/cart/merge { items: [{ productId, variantId, quantity }] }
 * Gộp dòng trùng biến thể, số lượng tối đa MAX_LINE_QUANTITY. allowEmpty: preview nhận [] .
 */
export function validateCartItems(body = {}, { allowEmpty = false } = {}) {
  const errors = {};
  const raw = body.items;
  if (!Array.isArray(raw) || (!allowEmpty && raw.length === 0)) {
    return { errors: { items: 'Danh sách sản phẩm không hợp lệ' }, data: { items: [] } };
  }
  if (raw.length > MAX_CART_LINES) return { errors: { items: `Tối đa ${MAX_CART_LINES} sản phẩm` }, data: { items: [] } };

  const merged = new Map();
  raw.forEach((item, i) => {
    const productId = item?.productId;
    const variantId = item?.variantId;
    const quantity = item?.quantity;
    if (!isId(productId) || !isId(variantId)) errors[`items.${i}`] = 'Sản phẩm không hợp lệ';
    else if (checkQuantity(quantity)) errors[`items.${i}`] = checkQuantity(quantity);
    else {
      const key = `${productId}:${variantId}`;
      const prev = merged.get(key);
      merged.set(key, { productId, variantId, quantity: Math.min((prev?.quantity ?? 0) + quantity, MAX_LINE_QUANTITY) });
    }
  });
  return { errors, data: { items: [...merged.values()] } };
}
export const validateCartPreview = (body) => validateCartItems(body, { allowEmpty: true });

// ---------- Admin: người dùng, thống kê ----------

// PATCH /api/admin/users/:id/lock { locked, reason? }
export function validateUserLock(body = {}) {
  const errors = {};
  if (typeof body.locked !== 'boolean') errors.locked = 'Giá trị khóa không hợp lệ';
  const reason = str(body.reason);
  if (reason.length > 300) errors.reason = 'Lý do tối đa 300 ký tự';
  return { errors, data: { locked: body.locked, reason } };
}

// GET /api/admin/users?q=&status=&role=&page=&limit=
export function parseAdminUserQuery(query = {}) {
  const { page, limit, q } = parseAdminOrderQuery(query);
  return {
    page,
    limit,
    q,
    status: ['active', 'locked'].includes(query.status) ? query.status : null,
    role: ['user', 'admin'].includes(query.role) ? query.role : null,
  };
}

// GET /api/admin/stats?months=12
export function parseStatsQuery(query = {}, allowed = [3, 6, 12, 24]) {
  const months = Number.parseInt(query.months, 10);
  return { months: allowed.includes(months) ? months : 12 };
}

import mongoose from 'mongoose';
import { MAX_LINE_QUANTITY } from '../models/Cart.js';
import { PAYMENT_METHODS } from '../models/Order.js';
import { validateAddressFields } from './account.validator.js';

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
 * note?, paymentMethod ("cod"), expectedTotal? (tổng tiền khách thấy lúc bấm đặt hàng)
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
  data.paymentMethod = method;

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

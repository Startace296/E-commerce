import { COUPON_CODE_RE, COUPON_TYPES } from '../../models/order/Coupon.js';

const MAX_MONEY = 1_000_000_000;
const str = (v) => (typeof v === 'string' ? v.trim() : '');
const blank = (v) => v === undefined || v === null || v === '';

// Số nguyên không âm (hoặc null khi để trống và cho phép trống)
function money(value, { field, errors, label, allowNull = false, min = 0 }) {
  if (blank(value)) {
    if (allowNull) return null;
    errors[field] = `Vui lòng nhập ${label}`;
    return undefined;
  }
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > MAX_MONEY) {
    errors[field] = `${label[0].toUpperCase()}${label.slice(1)} phải là số nguyên từ ${min}`;
    return undefined;
  }
  return n;
}

function date(value, { field, errors }) {
  if (blank(value)) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) {
    errors[field] = 'Ngày không hợp lệ';
    return undefined;
  }
  return d;
}

/**
 * POST / PUT /api/admin/coupons
 * { code, description?, type (percent | fixed), value, maxDiscount?, minSubtotal?, startsAt?, expiresAt?,
 *   usageLimit?, perUserLimit?, isActive? }. Trống = không giới hạn (maxDiscount, usageLimit, perUserLimit).
 */
export function validateCoupon(body = {}) {
  const errors = {};
  const code = str(body.code).toUpperCase();
  if (!COUPON_CODE_RE.test(code)) errors.code = 'Mã gồm 3 – 30 ký tự: chữ không dấu, số, - hoặc _';

  const description = str(body.description);
  if (description.length > 200) errors.description = 'Mô tả tối đa 200 ký tự';

  const type = body.type;
  if (!Object.hasOwn(COUPON_TYPES, type ?? '')) errors.type = 'Chọn loại giảm giá';

  const value = money(body.value, { field: 'value', errors, label: 'mức giảm', min: 1 });
  if (type === 'percent' && value > 100) errors.value = 'Giảm theo % tối đa 100';

  const data = {
    code,
    description,
    type,
    value,
    maxDiscount: type === 'percent' ? money(body.maxDiscount, { field: 'maxDiscount', errors, label: 'mức giảm tối đa', allowNull: true, min: 1 }) : null,
    minSubtotal: blank(body.minSubtotal) ? 0 : money(body.minSubtotal, { field: 'minSubtotal', errors, label: 'đơn tối thiểu' }),
    startsAt: date(body.startsAt, { field: 'startsAt', errors }),
    expiresAt: date(body.expiresAt, { field: 'expiresAt', errors }),
    usageLimit: money(body.usageLimit, { field: 'usageLimit', errors, label: 'tổng số lượt', allowNull: true, min: 1 }),
    perUserLimit: money(body.perUserLimit, { field: 'perUserLimit', errors, label: 'số lượt mỗi khách', allowNull: true, min: 1 }),
    isActive: body.isActive === undefined ? true : body.isActive === true,
    isPublic: body.isPublic === true,
  };
  if (data.startsAt && data.expiresAt && data.expiresAt <= data.startsAt) {
    errors.expiresAt = 'Ngày hết hạn phải sau ngày bắt đầu';
  }
  return { errors, data };
}

// PATCH /api/admin/coupons/:id/status { isActive }
export function validateCouponStatus(body = {}) {
  return typeof body.isActive === 'boolean'
    ? { errors: {}, data: { isActive: body.isActive } }
    : { errors: { isActive: 'isActive phải là true hoặc false' }, data: {} };
}

// POST /api/coupons/check { code }
export function validateCouponCheck(body = {}) {
  const code = str(body.code).toUpperCase();
  return code && code.length <= 30
    ? { errors: {}, data: { code } }
    : { errors: { code: 'Vui lòng nhập mã giảm giá' }, data: {} };
}

// GET /api/admin/coupons?q=&state=&page=&limit=
export const COUPON_STATES = ['active', 'expired', 'inactive'];

import mongoose from 'mongoose';
import Coupon from '../../models/order/Coupon.js';
import AppError from '../../utils/AppError.js';
import { escapeRegex } from '../../utils/slugify.js';
import { formatVnd } from '../../utils/format.js';

const NOT_FOUND = 'Không tìm thấy mã giảm giá';
export const normalizeCode = (code) => String(code ?? '').trim().toUpperCase();

/** Số tiền giảm cho một tạm tính (làm tròn xuống đồng, không vượt tạm tính) */
export function computeDiscount(coupon, subtotal) {
  let discount = coupon.type === 'percent' ? Math.floor((subtotal * coupon.value) / 100) : coupon.value;
  if (coupon.type === 'percent' && coupon.maxDiscount != null) discount = Math.min(discount, coupon.maxDiscount);
  return Math.max(0, Math.min(discount, subtotal));
}

// Trạng thái hiển thị cho admin
export function couponState(coupon, now = new Date()) {
  if (!coupon.isActive) return 'inactive';
  if (coupon.expiresAt && coupon.expiresAt <= now) return 'expired';
  if (coupon.usageLimit != null && coupon.usedCount >= coupon.usageLimit) return 'used-up';
  if (coupon.startsAt && coupon.startsAt > now) return 'scheduled';
  return 'active';
}

/**
 * Kiểm tra mã cho một khách và một tạm tính. Lỗi -> AppError (400) với lý do cụ thể.
 * Chưa giữ lượt: đặt hàng gọi claimCouponUse trong cùng transaction.
 */
export async function checkCoupon(code, { userId, subtotal, now = new Date(), session = null }) {
  const coupon = await Coupon.findOne({ code: normalizeCode(code) }).session(session);
  if (!coupon || !coupon.isActive) throw new AppError('Mã giảm giá không tồn tại hoặc đã ngừng áp dụng', 400);
  if (coupon.startsAt && coupon.startsAt > now) throw new AppError('Mã giảm giá chưa đến thời gian áp dụng', 400);
  if (coupon.expiresAt && coupon.expiresAt <= now) throw new AppError('Mã giảm giá đã hết hạn', 400);
  if (coupon.usageLimit != null && coupon.usedCount >= coupon.usageLimit) {
    throw new AppError('Mã giảm giá đã hết lượt sử dụng', 400);
  }
  if (subtotal < coupon.minSubtotal) {
    throw new AppError(`Mã này áp dụng cho đơn từ ${formatVnd(coupon.minSubtotal)} (chưa tính phí giao hàng)`, 400);
  }
  if (coupon.perUserLimit != null && userId) {
    // Đơn đã hủy không tính (lượt được trả lại)
    const used = await mongoose
      .model('Order')
      .countDocuments({ user: userId, 'coupon.code': coupon.code, status: { $ne: 'cancelled' } })
      .session(session);
    if (used >= coupon.perUserLimit) throw new AppError('Bạn đã dùng hết lượt của mã giảm giá này', 400);
  }
  return { coupon, discount: computeDiscount(coupon, subtotal) };
}

/**
 * Giữ một lượt dùng trong MỘT lệnh có điều kiện: còn lượt mới tăng usedCount.
 * Hai khách cùng dùng lượt cuối thì chỉ một người được.
 */
export async function claimCouponUse(couponId, session = null) {
  const r = await Coupon.updateOne(
    {
      _id: couponId,
      isActive: true,
      $or: [{ usageLimit: null }, { $expr: { $lt: ['$usedCount', '$usageLimit'] } }],
    },
    { $inc: { usedCount: 1 } },
    { session }
  );
  if (r.modifiedCount !== 1) throw new AppError('Mã giảm giá vừa hết lượt sử dụng', 409);
}

/** Trả lại lượt (đơn bị hủy, hoặc đặt hàng thất bại giữa chừng) */
export async function releaseCouponUse(code, session = null) {
  if (!code) return;
  await Coupon.updateOne({ code: normalizeCode(code), usedCount: { $gt: 0 } }, { $inc: { usedCount: -1 } }, { session });
}

export const MAX_AVAILABLE = 20;

/**
 * Mã công khai đang áp dụng, cho trang thanh toán: mỗi mã kèm số tiền giảm với giỏ hiện tại,
 * hoặc lý do chưa dùng được (chưa đủ đơn tối thiểu, đã dùng hết lượt). Dùng được trước, giảm nhiều trước.
 */
export async function availableCoupons({ userId, subtotal, now = new Date() }) {
  const coupons = await Coupon.find({
    isPublic: true,
    isActive: true,
    $and: [
      { $or: [{ startsAt: null }, { startsAt: { $lte: now } }] },
      { $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }] },
      { $or: [{ usageLimit: null }, { $expr: { $lt: ['$usedCount', '$usageLimit'] } }] },
    ],
  })
    .limit(100)
    .lean();
  if (!coupons.length) return [];

  // Số lượt khách này đã dùng mỗi mã (đơn chưa hủy)
  const used = await mongoose.model('Order').aggregate([
    { $match: { user: userId, 'coupon.code': { $in: coupons.map((c) => c.code) }, status: { $ne: 'cancelled' } } },
    { $group: { _id: '$coupon.code', n: { $sum: 1 } } },
  ]);
  const usedBy = new Map(used.map((u) => [u._id, u.n]));

  return coupons
    .map((c) => {
      let reason = '';
      if (c.perUserLimit != null && (usedBy.get(c.code) ?? 0) >= c.perUserLimit) reason = 'Bạn đã dùng hết lượt của mã này';
      else if (subtotal < c.minSubtotal) reason = `Mua thêm ${formatVnd(c.minSubtotal - subtotal)} để dùng mã này`;
      return {
        code: c.code,
        description: c.description,
        type: c.type,
        value: c.value,
        maxDiscount: c.maxDiscount,
        minSubtotal: c.minSubtotal,
        expiresAt: c.expiresAt,
        eligible: !reason,
        discount: reason ? 0 : computeDiscount(c, subtotal),
        reason,
      };
    })
    .sort((a, b) => Number(b.eligible) - Number(a.eligible) || b.discount - a.discount || a.minSubtotal - b.minSubtotal)
    .slice(0, MAX_AVAILABLE);
}

// ---------- Admin ----------

const withState = (c, now) => ({ ...(c.toJSON ? c.toJSON() : c), state: couponState(c, now) });

export async function adminListCoupons({ page = 1, limit = 20, q = '', state = null, now = new Date() } = {}) {
  const filter = {};
  if (q) filter.code = { $regex: `^${escapeRegex(normalizeCode(q))}` };
  if (state === 'inactive') filter.isActive = false;
  else if (state === 'expired') Object.assign(filter, { isActive: true, expiresAt: { $ne: null, $lte: now } });
  else if (state === 'active') {
    Object.assign(filter, {
      isActive: true,
      $and: [
        { $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }] },
        { $or: [{ startsAt: null }, { startsAt: { $lte: now } }] },
        { $or: [{ usageLimit: null }, { $expr: { $lt: ['$usedCount', '$usageLimit'] } }] },
      ],
    });
  }
  const [items, total] = await Promise.all([
    Coupon.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Coupon.countDocuments(filter),
  ]);
  return { items: items.map((c) => withState(c, now)), page, limit, total, totalPages: Math.ceil(total / limit) };
}

async function findOr404(id) {
  const coupon = mongoose.isValidObjectId(id) ? await Coupon.findById(id) : null;
  if (!coupon) throw new AppError(NOT_FOUND, 404);
  return coupon;
}

function duplicateCode(err) {
  if (err?.code === 11000) throw new AppError('Mã này đã tồn tại', 409, { code: 'Mã này đã tồn tại' });
  throw err;
}

export async function createCoupon(data) {
  const coupon = await Coupon.create(data).catch(duplicateCode);
  return withState(coupon);
}

export async function updateCoupon(id, data) {
  const coupon = await findOr404(id);
  // Mã đã có người dùng thì không đổi được chữ (đơn cũ lưu mã này, và đếm lượt mỗi khách theo mã)
  if (data.code && normalizeCode(data.code) !== coupon.code && coupon.usedCount > 0) {
    throw new AppError('Mã đã có người dùng, không đổi được mã. Hãy tạo mã mới.', 409, {
      code: 'Mã đã có người dùng, không đổi được',
    });
  }
  coupon.set(data);
  await coupon.save().catch(duplicateCode);
  return withState(coupon);
}

export async function deleteCoupon(id) {
  const coupon = await findOr404(id);
  if (coupon.usedCount > 0) {
    throw new AppError('Mã đã có người dùng nên không xóa được (đơn cũ vẫn ghi mã này). Hãy tắt mã thay vì xóa.', 409);
  }
  await coupon.deleteOne();
}

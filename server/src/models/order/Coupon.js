import mongoose from 'mongoose';

export const COUPON_TYPES = {
  percent: 'Giảm theo %',
  fixed: 'Giảm số tiền',
};
export const COUPON_CODE_RE = /^[A-Z0-9_-]{3,30}$/;

const couponSchema = new mongoose.Schema(
  {
    // Mã khách nhập: chữ hoa, số, - và _ (vd. CHAOHE10). Lưu chữ hoa, khách gõ thường vẫn khớp.
    code: { type: String, required: true, unique: true, uppercase: true, trim: true, match: COUPON_CODE_RE },
    description: { type: String, trim: true, maxlength: 200, default: '' },
    type: { type: String, enum: Object.keys(COUPON_TYPES), required: true },
    // percent: 1 – 100 (%); fixed: số tiền giảm (đ)
    value: { type: Number, required: true, min: 1 },
    // Chỉ cho percent: giảm tối đa bao nhiêu (null = không giới hạn)
    maxDiscount: { type: Number, min: 0, default: null },
    // Tạm tính tối thiểu để dùng mã
    minSubtotal: { type: Number, min: 0, default: 0 },
    startsAt: { type: Date, default: null },
    expiresAt: { type: Date, default: null },
    // Tổng số lượt (null = không giới hạn); usedCount do hệ thống tăng / giảm
    usageLimit: { type: Number, min: 1, default: null },
    // Số lượt mỗi khách (null = không giới hạn)
    perUserLimit: { type: Number, min: 1, default: 1 },
    usedCount: { type: Number, min: 0, default: 0 },
    isActive: { type: Boolean, default: true },
    // Hiện trong danh sách "Mã có thể dùng" ở trang thanh toán (khách bấm chọn, không cần gõ).
    // Tắt: mã riêng, chỉ ai biết mã mới dùng được (gửi qua email, mạng xã hội...).
    isPublic: { type: Boolean, default: false },
  },
  { timestamps: true }
);

couponSchema.index({ createdAt: -1 });
couponSchema.index({ isPublic: 1, isActive: 1 });

couponSchema.pre('validate', function () {
  if (this.type === 'percent' && this.value > 100) this.invalidate('value', 'Giảm theo % tối đa 100');
  if (this.type === 'fixed') this.maxDiscount = null;
  if (this.startsAt && this.expiresAt && this.expiresAt <= this.startsAt) {
    this.invalidate('expiresAt', 'Ngày hết hạn phải sau ngày bắt đầu');
  }
});

couponSchema.set('toJSON', {
  transform(doc, ret) {
    delete ret.__v;
    return ret;
  },
});

export default mongoose.models.Coupon || mongoose.model('Coupon', couponSchema);

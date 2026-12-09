import mongoose from 'mongoose';
import imageSchema from '../schemas/image.schema.js';

export const MAX_REVIEW_IMAGES = 3;
export const MAX_REVIEW_TEXT = 1000;

// Đánh giá sản phẩm: chỉ khách đã nhận hàng (đơn "Đã giao" có sản phẩm này), mỗi khách một
// đánh giá cho mỗi sản phẩm (sửa được). Admin ẩn đánh giá vi phạm: không hiện, không tính điểm.
const reviewSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // Đơn đã giao chứng minh khách đã mua; lưu phân loại đã mua để hiện "Phân loại: 50ml"
    order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true },
    variantName: { type: String, default: '' },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, trim: true, maxlength: MAX_REVIEW_TEXT, default: '' },
    images: {
      type: [imageSchema],
      default: [],
      validate: [(v) => v.length <= MAX_REVIEW_IMAGES, `Tối đa ${MAX_REVIEW_IMAGES} ảnh`],
    },
    // Lần cuối KHÁCH sửa (admin ẩn / hiện không tính là sửa)
    editedAt: { type: Date, default: null },
    // Cửa hàng trả lời (hiện ngay dưới đánh giá). null = chưa trả lời.
    reply: {
      type: new mongoose.Schema(
        {
          text: { type: String, trim: true, maxlength: MAX_REVIEW_TEXT, required: true },
          at: { type: Date, default: Date.now },
          by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        },
        { _id: false }
      ),
      default: null,
    },
    isHidden: { type: Boolean, default: false },
    hiddenReason: { type: String, trim: true, maxlength: 300, default: '' },
  },
  { timestamps: true }
);

// Mỗi khách một đánh giá cho một sản phẩm
reviewSchema.index({ product: 1, user: 1 }, { unique: true });
// Trang sản phẩm: đánh giá đang hiện, mới nhất trước, lọc theo số sao
reviewSchema.index({ product: 1, isHidden: 1, createdAt: -1 });
reviewSchema.index({ product: 1, isHidden: 1, rating: 1, createdAt: -1 });
// Trang admin
reviewSchema.index({ createdAt: -1 });

reviewSchema.set('toJSON', {
  transform(doc, ret) {
    delete ret.__v;
    return ret;
  },
});

export default mongoose.models.Review || mongoose.model('Review', reviewSchema);

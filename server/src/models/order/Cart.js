import mongoose from 'mongoose';

export const MAX_CART_LINES = 50;
export const MAX_LINE_QUANTITY = 99;

// Một dòng giỏ hàng = một biến thể. KHÔNG lưu giá: giá luôn đọc mới từ Product
// (admin đổi giá thì giỏ hàng hiện giá mới; đơn hàng mới chốt giá).
const cartItemSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    variant: { type: mongoose.Schema.Types.ObjectId, required: true },
    quantity: { type: Number, required: true, min: 1, max: MAX_LINE_QUANTITY },
  },
  { timestamps: { createdAt: 'addedAt', updatedAt: false } }
);

const cartSchema = new mongoose.Schema(
  {
    // Mỗi user một giỏ (chỉ user đã đăng nhập mới có giỏ)
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    items: {
      type: [cartItemSchema],
      default: [],
      validate: [(v) => v.length <= MAX_CART_LINES, `Giỏ hàng tối đa ${MAX_CART_LINES} sản phẩm`],
    },
  },
  {
    timestamps: true,
    // Hai request sửa giỏ cùng lúc: request lưu sau bị báo VersionError thay vì âm thầm ghi đè
    // thay đổi của request trước (service thử lại).
    optimisticConcurrency: true,
  }
);

cartSchema.set('toJSON', {
  transform(doc, ret) {
    delete ret.__v;
    return ret;
  },
});

export default mongoose.models.Cart || mongoose.model('Cart', cartSchema);

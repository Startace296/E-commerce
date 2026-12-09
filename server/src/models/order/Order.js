import mongoose from 'mongoose';
import { addressSnapshotSchema } from '../schemas/address.schema.js';

// Trạng thái đơn. Khách chỉ tự hủy được khi đơn còn "pending" (chưa xác nhận).
export const ORDER_STATUSES = {
  pending: 'Chờ xác nhận',
  confirmed: 'Đã xác nhận',
  shipping: 'Đang giao',
  delivered: 'Đã giao',
  cancelled: 'Đã hủy',
};
export const CANCELLABLE_STATUSES = ['pending']; // khách tự hủy

// Chuyển trạng thái hợp lệ (admin). Hủy ở bất kỳ bước nào trước "Đã giao" đều hoàn kho.
// Chờ xác nhận có thể chuyển thẳng sang Đang giao (cửa hàng xác nhận và gửi hàng cùng lúc).
export const ORDER_TRANSITIONS = {
  pending: ['confirmed', 'shipping', 'cancelled'],
  confirmed: ['shipping', 'cancelled'],
  shipping: ['delivered', 'cancelled'],
  delivered: [],
  cancelled: [],
};

// Ai đổi trạng thái: khách, admin, hay hệ thống (tự hủy đơn quá hạn)
export const STATUS_ACTORS = ['customer', 'admin', 'system'];
export const PAYMENT_METHODS = { cod: 'Thanh toán khi nhận hàng (COD)', momo: 'Ví MoMo / thẻ ATM qua MoMo' };
// Trạng thái thanh toán. COD: "Đã thanh toán" khi giao thành công.
export const PAYMENT_STATUSES = {
  unpaid: 'Chưa thanh toán',
  paid: 'Đã thanh toán',
  refunded: 'Đã hoàn tiền',
  refund_failed: 'Hoàn tiền thất bại',
};

// Dòng đơn hàng: CHỤP LẠI tên, biến thể, giá, ảnh tại thời điểm mua. Sau này admin đổi giá,
// đổi tên hay xóa sản phẩm thì đơn cũ vẫn hiện đúng những gì khách đã mua.
const orderItemSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    variant: { type: mongoose.Schema.Types.ObjectId, required: true },
    name: { type: String, required: true },
    slug: { type: String, required: true },
    variantName: { type: String, required: true },
    sku: { type: String, required: true },
    image: { type: String, default: null },
    price: { type: Number, required: true, min: 0 },
    quantity: { type: Number, required: true, min: 1 },
    lineTotal: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const statusEntrySchema = new mongoose.Schema(
  {
    status: { type: String, enum: Object.keys(ORDER_STATUSES), required: true },
    at: { type: Date, default: Date.now },
    note: { type: String, default: '' },
    by: { type: String, enum: STATUS_ACTORS, default: 'customer' },
  },
  { _id: false }
);

// Mỗi lần khách bấm thanh toán MoMo là một yêu cầu với orderId riêng (MoMo không cho dùng lại)
const paymentAttemptSchema = new mongoose.Schema(
  { orderId: { type: String, required: true }, requestId: { type: String, required: true }, at: { type: Date, default: Date.now } },
  { _id: false }
);

const paymentSchema = new mongoose.Schema(
  {
    status: { type: String, enum: Object.keys(PAYMENT_STATUSES), default: 'unpaid' },
    attempts: { type: [paymentAttemptSchema], default: [] },
    // Hết hạn thanh toán online: quá hạn chưa trả thì đơn tự hủy
    expiresAt: { type: Date, default: null },
    transId: { type: String, default: null }, // mã giao dịch MoMo
    payType: { type: String, default: null }, // qr, napas, credit, webApp...
    paidAt: { type: Date, default: null },
    refundedAt: { type: Date, default: null },
    refundTransId: { type: String, default: null },
    lastError: { type: String, default: '' },
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    // Mã đơn cho người đọc: DH + yymmdd + 6 ký tự ngẫu nhiên, vd. DH261127K3F9QZ
    orderNumber: { type: String, required: true, unique: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    items: { type: [orderItemSchema], required: true },
    shippingAddress: { type: addressSnapshotSchema, required: true },
    note: { type: String, trim: true, maxlength: 500, default: '' },
    paymentMethod: { type: String, enum: Object.keys(PAYMENT_METHODS), default: 'cod' },
    payment: { type: paymentSchema, default: () => ({}) },
    subtotal: { type: Number, required: true, min: 0 },
    // Mã giảm giá đã dùng (chụp lại lúc đặt) và số tiền được giảm
    coupon: {
      type: new mongoose.Schema({ code: String, type: String, value: Number }, { _id: false }),
      default: null,
    },
    discount: { type: Number, min: 0, default: 0 },
    shippingFee: { type: Number, required: true, min: 0 },
    total: { type: Number, required: true, min: 0 },
    status: { type: String, enum: Object.keys(ORDER_STATUSES), default: 'pending' },
    statusHistory: { type: [statusEntrySchema], default: [] },
    cancelledAt: { type: Date, default: null },
    cancelReason: { type: String, trim: true, maxlength: 300, default: '' },
    cancelledBy: { type: String, enum: [...STATUS_ACTORS, null], default: null },
    // Lúc giao thành công: doanh thu được tính vào tháng này (dashboard)
    deliveredAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// Lịch sử đơn của một user, mới nhất trước
orderSchema.index({ user: 1, createdAt: -1 });
// Trang quản lý đơn (lọc theo trạng thái) và job tự hủy đơn "Chờ xác nhận" quá hạn
orderSchema.index({ status: 1, createdAt: -1 });
// Dashboard: doanh thu theo tháng giao hàng
orderSchema.index({ status: 1, deliveredAt: 1 });
// Kết quả MoMo gửi về: tìm đơn theo orderId của lần thanh toán
orderSchema.index({ 'payment.attempts.orderId': 1 });
// Đếm lượt dùng mã giảm giá của một khách
orderSchema.index({ user: 1, 'coupon.code': 1 });

orderSchema.set('toJSON', {
  transform(doc, ret) {
    delete ret.__v;
    return ret;
  },
});

export default mongoose.models.Order || mongoose.model('Order', orderSchema);

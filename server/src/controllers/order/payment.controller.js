import Order from '../../models/order/Order.js';
import User from '../../models/auth/User.js';
import * as payments from '../../services/payment/payment.service.js';
import { sendOrderPlacedEmail } from '../../services/mail/orderMail.service.js';
import AppError from '../../utils/AppError.js';
import { reportError } from '../../utils/monitoring.js';

// Thanh toán online (MoMo). IPN và trang quay về đều công khai: tin cậy nhờ chữ ký MoMo,
// không nhờ đăng nhập (khách có thể quay về từ thiết bị khác, hoặc phiên đã hết hạn).

export function listMethods(req, res) {
  res.json({ methods: payments.paymentMethods() });
}

async function afterResult(result) {
  if (!result.justPaid) return;
  // Đơn MoMo: email xác nhận gửi khi đã thanh toán
  const user = await User.findById(result.order.user, { name: 1, email: 1 }).lean();
  if (user) sendOrderPlacedEmail(result.order, user).catch((err) =>
    reportError(err, 'Gửi email xác nhận đơn thất bại', { area: 'email', orderNumber: result.order.orderNumber })
  );
}

// IPN do server MoMo gọi. Trả 204 để MoMo không gửi lại.
export async function momoIpn(req, res) {
  await afterResult(await payments.handleMomoResult(req.body, { source: 'ipn' }));
  res.status(204).end();
}

// Trang /checkout/momo-return gửi lại các tham số MoMo gắn trên URL.
// Chạy được cả khi máy dev không nhận được IPN (MoMo không gọi được tới localhost).
export async function momoReturn(req, res) {
  const params = req.body && typeof req.body === 'object' ? req.body : {};
  const result = await payments.handleMomoResult(params, { source: 'return' });
  await afterResult(result);
  res.json({
    orderNumber: result.order.orderNumber,
    paid: result.paid,
    paymentStatus: result.order.payment.status,
    orderStatus: result.order.status,
    message: result.message,
  });
}

export async function adminRetryRefund(req, res) {
  const order = await payments.retryRefund(req.params.orderNumber);
  if (!order) throw new AppError('Không tìm thấy đơn hàng', 404);
  res.json({ order: await Order.findById(order._id).populate('user', 'name email phone') });
}

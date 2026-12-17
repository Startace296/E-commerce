import crypto from 'node:crypto';
import Order, { PAYMENT_METHODS } from '../../models/order/Order.js';
import { env } from '../../config/env.js';
import AppError from '../../utils/AppError.js';
import * as momo from './momo.service.js';
import { logger } from '../../utils/logger.js';
import { reportError } from '../../utils/monitoring.js';

const NOT_FOUND = 'Không tìm thấy đơn hàng';

/** Phương thức thanh toán đang bật (trang thanh toán hiện theo danh sách này) */
export function paymentMethods() {
  return Object.entries(PAYMENT_METHODS).map(([key, label]) => ({
    key,
    label,
    enabled: key === 'cod' || (key === 'momo' && momo.isMomoEnabled()),
  }));
}

export const isMethodEnabled = (key) => paymentMethods().some((m) => m.key === key && m.enabled);

export function paymentDeadline(from = new Date()) {
  return new Date(from.getTime() + env.momo.paymentTimeoutMinutes * 60 * 1000);
}

// orderId gửi MoMo: mã đơn + hậu tố ngẫu nhiên (mỗi lần thanh toán một mã, MoMo không nhận trùng)
const momoOrderId = (orderNumber) => `${orderNumber}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

/**
 * Tạo yêu cầu thanh toán MoMo cho đơn -> { payUrl }.
 * Chỉ khi đơn còn "Chờ xác nhận", chưa thanh toán và chưa hết hạn thanh toán.
 */
export async function startMomoPayment(order, now = new Date()) {
  if (!momo.isMomoEnabled()) throw new AppError('Thanh toán MoMo đang tạm tắt', 503);
  if (order.paymentMethod !== 'momo') throw new AppError('Đơn này thanh toán khi nhận hàng', 409);
  if (order.status !== 'pending') throw new AppError('Đơn không còn chờ thanh toán', 409);
  if (order.payment?.status === 'paid') throw new AppError('Đơn đã được thanh toán', 409);
  if (order.payment?.expiresAt && order.payment.expiresAt <= now) {
    throw new AppError('Đơn đã quá hạn thanh toán. Vui lòng đặt lại.', 409);
  }
  if (order.total < momo.MIN_AMOUNT || order.total > momo.MAX_AMOUNT) {
    throw new AppError('Số tiền đơn hàng nằm ngoài giới hạn thanh toán của MoMo (1.000đ – 50.000.000đ)', 400);
  }

  const orderId = momoOrderId(order.orderNumber);
  const expireMinutes = order.payment?.expiresAt
    ? Math.max(1, Math.floor((order.payment.expiresAt.getTime() - now.getTime()) / 60000))
    : env.momo.paymentTimeoutMinutes;
  const { payUrl } = await momo.createPayment({
    orderId,
    requestId: orderId,
    amount: order.total,
    orderInfo: `Thanh toán đơn hàng ${order.orderNumber} tại Cosmetics Shop`,
    expireMinutes,
  });
  // Ghi lại orderId để nhận ra kết quả MoMo gửi về
  await Order.updateOne(
    { _id: order._id },
    { $push: { 'payment.attempts': { orderId, requestId: orderId, at: now } }, $set: { 'payment.lastError': '' } }
  );
  return { payUrl };
}

/** Khách bấm "Thanh toán lại" ở trang đơn hàng */
export async function retryMomoPayment(userId, orderNumber) {
  const order = await Order.findOne({ user: userId, orderNumber: String(orderNumber).toUpperCase() });
  if (!order) throw new AppError(NOT_FOUND, 404);
  return startMomoPayment(order);
}

/**
 * Xử lý kết quả MoMo gửi về: IPN (server MoMo gọi) hoặc trang khách khi MoMo chuyển khách quay lại.
 * Hai đường có thể tới cùng lúc / lặp lại: chỉ lần đầu đổi sang "Đã thanh toán".
 * @param {{ source?: 'ipn' | 'return', now?: Date }} [options] source: kết quả tới từ đường nào (ghi log)
 * @returns {{ order, paid: boolean, justPaid: boolean, message: string }}
 */
export async function handleMomoResult(params, { source = 'ipn', now = new Date() } = {}) {
  // Chỉ ghi các trường cần đối soát, cắt ngắn vì ai cũng gọi được API này
  const short = (v) => (v === undefined ? undefined : String(v).slice(0, 100));
  const info = {
    area: 'momo',
    source,
    orderId: short(params?.orderId),
    transId: short(params?.transId),
    resultCode: short(params?.resultCode),
    amount: short(params?.amount),
  };
  if (!momo.verifyResult(params)) {
    const err = new AppError('Chữ ký MoMo không hợp lệ', 400);
    // Có thể là người lạ gọi thử, nhưng cũng có thể do cấu hình sai khóa: khi đó mọi thanh toán đều mất
    reportError(err, 'Từ chối kết quả MoMo: sai chữ ký', info, { throttleKey: `momo-signature-${source}` });
    throw err;
  }
  const order = await Order.findOne({ 'payment.attempts.orderId': String(params.orderId) });
  if (!order) {
    const err = new AppError(NOT_FOUND, 404);
    reportError(err, 'MoMo báo kết quả cho đơn không tồn tại', info);
    throw err;
  }
  info.orderNumber = order.orderNumber;

  const success = Number(params.resultCode) === 0;
  if (!success) {
    logger.warn({ ...info, reason: short(params.message) }, 'MoMo: thanh toán không thành công');
    if (order.payment.status !== 'paid') {
      await Order.updateOne({ _id: order._id, 'payment.status': 'unpaid' }, { $set: { 'payment.lastError': String(params.message || '') } });
    }
    return { order, paid: order.payment.status === 'paid', justPaid: false, message: String(params.message || 'Thanh toán không thành công') };
  }
  if (Number(params.amount) !== order.total) {
    // Không xảy ra nếu chữ ký đúng (số tiền do shop gửi đi); vẫn chặn để chắc chắn
    const err = new AppError('Số tiền thanh toán không khớp với đơn hàng', 400);
    reportError(err, 'MoMo báo số tiền khác tổng đơn', { ...info, total: order.total });
    throw err;
  }

  const paid = await Order.findOneAndUpdate(
    { _id: order._id, 'payment.status': 'unpaid' },
    {
      $set: {
        'payment.status': 'paid',
        'payment.transId': String(params.transId),
        'payment.payType': params.payType ? String(params.payType) : null,
        'payment.paidAt': now,
        'payment.lastError': '',
      },
      $push: {
        statusHistory: { status: order.status, at: now, note: `Đã thanh toán qua MoMo (mã giao dịch ${params.transId})`, by: 'system' },
      },
    },
    { returnDocument: 'after' }
  );
  if (!paid) {
    logger.info(info, 'MoMo: kết quả lặp lại, bỏ qua');
    const current = await Order.findById(order._id);
    return { order: current, paid: current.payment.status === 'paid', justPaid: false, message: 'Đơn đã được thanh toán' };
  }
  // Tiền về sau khi đơn đã bị hủy (quá hạn, khách hủy): hoàn tiền ngay
  if (paid.status === 'cancelled') {
    logger.warn(info, 'MoMo: tiền về sau khi đơn đã hủy, hoàn tiền ngay');
    const refunded = await refundOrderPayment(paid, 'Đơn đã hủy trước khi nhận được thanh toán');
    return { order: refunded, paid: true, justPaid: false, message: 'Đơn đã bị hủy nên tiền được hoàn lại' };
  }
  logger.info(info, 'MoMo: đơn đã thanh toán');
  return { order: paid, paid: true, justPaid: true, message: 'Thanh toán thành công' };
}

/**
 * Hoàn tiền MoMo cho đơn đã thanh toán (gọi sau khi đơn chuyển sang "Đã hủy").
 * Thất bại thì ghi "Hoàn tiền thất bại" để admin xử lý thủ công trên trang MoMo Business; không ném lỗi.
 */
export async function refundOrderPayment(order, reason = 'Hủy đơn hàng', now = new Date()) {
  if (order.paymentMethod !== 'momo' || order.payment?.status !== 'paid' || !order.payment.transId) return order;
  const refundId = `${order.orderNumber}-RF${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  let result;
  try {
    result = await momo.refundPayment({
      orderId: refundId,
      requestId: refundId,
      amount: order.total,
      transId: Number(order.payment.transId),
      description: `Hoàn tiền đơn ${order.orderNumber}: ${reason}`.slice(0, 200),
    });
  } catch (err) {
    result = { ok: false, message: err.message };
  }
  const info = { area: 'momo-refund', orderNumber: order.orderNumber, refundId, amount: order.total, transId: order.payment.transId };
  if (result.ok) logger.info(info, 'Đã hoàn tiền MoMo');
  else reportError(new Error(`Hoàn tiền thất bại: ${result.message}`), 'Hoàn tiền MoMo thất bại, cần xử lý thủ công', info);
  const update = result.ok
    ? {
        $set: { 'payment.status': 'refunded', 'payment.refundedAt': now, 'payment.refundTransId': String(result.transId ?? ''), 'payment.lastError': '' },
        $push: { statusHistory: { status: order.status, at: now, note: 'Đã hoàn tiền qua MoMo', by: 'system' } },
      }
    : {
        $set: { 'payment.status': 'refund_failed', 'payment.lastError': `Hoàn tiền thất bại: ${result.message}` },
        $push: { statusHistory: { status: order.status, at: now, note: 'Hoàn tiền MoMo thất bại, cửa hàng sẽ xử lý thủ công', by: 'system' } },
      };
  return Order.findOneAndUpdate({ _id: order._id, 'payment.status': 'paid' }, update, { returnDocument: 'after' }).then((o) => o ?? order);
}

/** Admin bấm "Thử hoàn tiền lại" khi lần trước thất bại */
export async function retryRefund(orderNumber) {
  const order = await Order.findOneAndUpdate(
    { orderNumber: String(orderNumber).toUpperCase(), status: 'cancelled', 'payment.status': 'refund_failed' },
    { $set: { 'payment.status': 'paid' } },
    { returnDocument: 'after' }
  );
  if (!order) throw new AppError('Đơn không ở trạng thái cần hoàn tiền lại', 409);
  return refundOrderPayment(order, 'Hoàn tiền lại theo yêu cầu cửa hàng');
}

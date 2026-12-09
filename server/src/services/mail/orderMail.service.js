import { env } from '../../config/env.js';
import { formatVnd } from '../../utils/format.js';
import { PAYMENT_METHODS } from '../../models/order/Order.js';
import { sendMail } from './mail.service.js';

// Nội dung email đơn hàng. Mọi dữ liệu do khách nhập (tên, địa chỉ, ghi chú, lý do hủy)
// được escape trước khi chèn vào HTML.

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

const orderUrl = (order) => `${env.publicSiteUrl}/orders/${order.orderNumber}`;
const addressLine = (a) => [a.street, a.ward, a.district, a.province].filter(Boolean).join(', ');
const dateTime = (d) =>
  new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(d));

function itemsTable(order) {
  const rows = order.items
    .map(
      (i) => `<tr>
        <td style="padding:8px 0;border-bottom:1px solid #f4f4f5">${escapeHtml(i.name)}<br><span style="color:#71717a;font-size:12px">${escapeHtml(i.variantName)} × ${i.quantity}</span></td>
        <td style="padding:8px 0;border-bottom:1px solid #f4f4f5;text-align:right;white-space:nowrap">${formatVnd(i.lineTotal)}</td>
      </tr>`
    )
    .join('');
  const totalRow = (label, value, bold = false) =>
    `<tr><td style="padding:4px 0;${bold ? 'font-weight:600' : 'color:#52525b'}">${label}</td><td style="padding:4px 0;text-align:right;${bold ? 'font-weight:600;color:#be123c' : ''}">${value}</td></tr>`;
  return `<table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:14px">${rows}
    ${totalRow('Tạm tính', formatVnd(order.subtotal))}
    ${order.discount > 0 ? totalRow(`Giảm giá${order.coupon?.code ? ` (${escapeHtml(order.coupon.code)})` : ''}`, `-${formatVnd(order.discount)}`) : ''}
    ${totalRow('Phí giao hàng', order.shippingFee === 0 ? 'Miễn phí' : formatVnd(order.shippingFee))}
    ${totalRow('Tổng cộng', formatVnd(order.total), true)}
  </table>`;
}

function layout(title, body) {
  return `<!doctype html><html lang="vi"><body style="margin:0;background:#fafafa;font-family:Arial,Helvetica,sans-serif;color:#18181b">
  <div style="max-width:560px;margin:0 auto;padding:24px">
    <p style="font-size:18px;font-weight:700;color:#e11d48;margin:0 0 16px">Cosmetics Shop</p>
    <div style="background:#fff;border:1px solid #e4e4e7;border-radius:12px;padding:24px">
      <h1 style="font-size:20px;margin:0 0 12px">${title}</h1>
      ${body}
    </div>
    <p style="font-size:12px;color:#a1a1aa;margin-top:16px">Email tự động, vui lòng không trả lời email này.</p>
  </div></body></html>`;
}

export function buildOrderPlacedEmail(order, user) {
  const a = order.shippingAddress;
  const subject = `Xác nhận đặt hàng ${order.orderNumber}`;
  const html = layout(
    'Cảm ơn bạn đã đặt hàng!',
    `<p>Chào ${escapeHtml(user.name)}, chúng tôi đã nhận được đơn hàng <b>${order.orderNumber}</b> lúc ${dateTime(order.createdAt)}.
      Cửa hàng sẽ liên hệ xác nhận sớm nhất.</p>
    ${itemsTable(order)}
    <p style="margin-top:16px;font-size:14px"><b>Giao tới:</b> ${escapeHtml(a.fullName)} · ${escapeHtml(a.phone)}<br>${escapeHtml(addressLine(a))}</p>
    <p style="font-size:14px"><b>Thanh toán:</b> ${PAYMENT_METHODS[order.paymentMethod] ?? order.paymentMethod}${order.payment?.status === 'paid' ? ' (đã thanh toán)' : ''}</p>
    ${order.note ? `<p style="font-size:14px"><b>Ghi chú:</b> ${escapeHtml(order.note)}</p>` : ''}
    <p style="margin-top:20px"><a href="${orderUrl(order)}" style="background:#e11d48;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600">Xem đơn hàng</a></p>`
  );
  const text = [
    `Chào ${user.name}, cảm ơn bạn đã đặt hàng tại Cosmetics Shop.`,
    `Mã đơn: ${order.orderNumber}`,
    ...order.items.map((i) => `- ${i.name} (${i.variantName}) x${i.quantity}: ${formatVnd(i.lineTotal)}`),
    `Tổng cộng: ${formatVnd(order.total)} (${PAYMENT_METHODS[order.paymentMethod] ?? order.paymentMethod})`,
    `Giao tới: ${a.fullName} - ${a.phone}, ${addressLine(a)}`,
    `Xem đơn hàng: ${orderUrl(order)}`,
  ].join('\n');
  return { subject, html, text };
}

const CANCEL_BY = {
  admin: 'Cửa hàng đã hủy đơn hàng của bạn.',
  system: 'Đơn hàng đã được tự động hủy vì quá lâu chưa được xác nhận.',
};

export function buildOrderCancelledEmail(order, user) {
  const subject = `Đơn hàng ${order.orderNumber} đã bị hủy`;
  const intro = CANCEL_BY[order.cancelledBy] ?? 'Đơn hàng của bạn đã được hủy.';
  const html = layout(
    `Đơn hàng ${order.orderNumber} đã bị hủy`,
    `<p>Chào ${escapeHtml(user.name)}, ${intro}</p>
    ${order.cancelReason ? `<p style="font-size:14px"><b>Lý do:</b> ${escapeHtml(order.cancelReason)}</p>` : ''}
    ${itemsTable(order)}
    <p style="margin-top:16px;font-size:14px">Bạn chưa bị tính tiền cho đơn này (thanh toán khi nhận hàng). Nếu cần hỗ trợ, vui lòng liên hệ cửa hàng.</p>
    <p style="margin-top:20px"><a href="${orderUrl(order)}" style="color:#e11d48">Xem đơn hàng</a></p>`
  );
  const text = [`Chào ${user.name}, ${intro}`, order.cancelReason ? `Lý do: ${order.cancelReason}` : '', `Xem đơn hàng: ${orderUrl(order)}`]
    .filter(Boolean)
    .join('\n');
  return { subject, html, text };
}

/** Gửi email; không bao giờ ném lỗi */
export async function sendOrderPlacedEmail(order, user) {
  if (!user?.email) return { ok: false, skipped: true };
  return sendMail({ to: user.email, ...buildOrderPlacedEmail(order, user) });
}

// ---------- Cửa hàng trả lời đánh giá ----------

const stars = (n) => '★'.repeat(n) + '☆'.repeat(5 - n);

export function buildReviewReplyEmail({ review, product, user, reply }) {
  const url = `${env.publicSiteUrl}/products/${encodeURIComponent(product.slug)}#reviews`;
  const subject = `Cosmetics Shop đã trả lời đánh giá của bạn về ${product.name}`;
  const html = layout(
    'Cửa hàng đã trả lời đánh giá của bạn',
    `<p>Chào ${escapeHtml(user.name)}, cảm ơn bạn đã đánh giá <b>${escapeHtml(product.name)}</b>.</p>
    <div style="border-left:3px solid #e4e4e7;padding:4px 12px;margin:12px 0;color:#52525b;font-size:14px">
      <p style="margin:0;color:#f59e0b">${stars(review.rating)}</p>
      ${review.comment ? `<p style="margin:4px 0 0;white-space:pre-line">${escapeHtml(review.comment)}</p>` : ''}
    </div>
    <p style="margin:16px 0 4px;font-weight:600;color:#be123c">Phản hồi từ Cosmetics Shop</p>
    <p style="margin:0;white-space:pre-line;font-size:14px">${escapeHtml(reply.text)}</p>
    <p style="margin-top:20px"><a href="${url}" style="background:#e11d48;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600">Xem trên trang sản phẩm</a></p>`
  );
  const text = `Chào ${user.name}, Cosmetics Shop đã trả lời đánh giá của bạn về ${product.name}:\n\n${reply.text}\n\nXem: ${url}`;
  return { subject, html, text };
}

export async function sendReviewReplyEmail(data) {
  if (!data?.user?.email) return { ok: false, skipped: true };
  return sendMail({ to: data.user.email, ...buildReviewReplyEmail(data) });
}

export async function sendOrderCancelledEmail(order, user) {
  if (!user?.email) return { ok: false, skipped: true };
  return sendMail({ to: user.email, ...buildOrderCancelledEmail(order, user) });
}

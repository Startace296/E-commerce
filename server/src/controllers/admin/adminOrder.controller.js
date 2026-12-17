import * as orders from '../../services/order/order.service.js';
import { sendOrderCancelledEmail } from '../../services/mail/orderMail.service.js';
import { TAGS, notifyStorefront } from '../../services/catalog/storefront.service.js';
import { parseAdminOrderQuery } from '../../validators/order/shop.validator.js';
import { reportError } from '../../utils/monitoring.js';

export async function adminListOrders(req, res) {
  res.json(await orders.adminListOrders(parseAdminOrderQuery(req.query)));
}

export async function adminGetOrder(req, res) {
  res.json({ order: await orders.adminGetOrder(req.params.orderNumber) });
}

export async function adminUpdateOrderStatus(req, res) {
  const order = await orders.adminUpdateStatus(req.params.orderNumber, req.body);
  if (order.status === 'cancelled') {
    // Hoàn kho -> trang khách cập nhật; báo khách qua email (không chờ, lỗi email không ảnh hưởng)
    await notifyStorefront(TAGS.product);
    sendOrderCancelledEmail(order, order.user).catch((err) =>
      reportError(err, 'Gửi email báo hủy đơn thất bại', { area: 'email', orderNumber: order.orderNumber })
    );
  }
  res.json({ order });
}

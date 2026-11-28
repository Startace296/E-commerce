import * as account from '../services/account.service.js';
import * as cart from '../services/cart.service.js';
import * as orders from '../services/order.service.js';
import { TAGS, notifyStorefront } from '../services/storefront.service.js';
import { sendOrderPlacedEmail } from '../services/orderMail.service.js';
import { parseListQuery } from '../validators/catalog.validator.js';

// Giỏ hàng, đơn hàng, hồ sơ của user đang đăng nhập (mọi route đều qua protect).
// Dữ liệu ghi đã được validate() làm sạch (xem routes).

// ---------- Hồ sơ, sổ địa chỉ ----------

export async function updateProfile(req, res) {
  const user = await account.updateProfile(req.user._id, req.body);
  res.json({ user: user.toJSON() });
}

export async function listAddresses(req, res) {
  res.json({ addresses: await account.listAddresses(req.user._id) });
}

export async function addAddress(req, res) {
  res.status(201).json(await account.addAddress(req.user._id, req.body));
}

export async function updateAddress(req, res) {
  res.json(await account.updateAddress(req.user._id, req.params.id, req.body));
}

export async function deleteAddress(req, res) {
  res.json({ addresses: await account.deleteAddress(req.user._id, req.params.id) });
}

export async function setDefaultAddress(req, res) {
  res.json({ addresses: await account.setDefaultAddress(req.user._id, req.params.id) });
}

// ---------- Giỏ hàng: mọi API trả về toàn bộ giỏ (client cập nhật badge từ count) ----------

export async function getCart(req, res) {
  res.json({ cart: await cart.getCart(req.user._id) });
}

export async function addCartItem(req, res) {
  res.status(201).json({ cart: await cart.addItem(req.user._id, req.body) });
}

export async function updateCartItem(req, res) {
  res.json({ cart: await cart.updateItem(req.user._id, req.params.itemId, req.body.quantity) });
}

export async function removeCartItem(req, res) {
  res.json({ cart: await cart.removeItem(req.user._id, req.params.itemId) });
}

// Khách chưa đăng nhập: xem giỏ lưu ở trình duyệt (không cần đăng nhập)
export async function previewCart(req, res) {
  res.json({ cart: await cart.previewItems(req.body.items) });
}

// Vừa đăng nhập: gộp giỏ ở trình duyệt vào giỏ tài khoản
export async function mergeCart(req, res) {
  res.json(await cart.mergeItems(req.user._id, req.body.items));
}

export async function clearCart(req, res) {
  res.json({ cart: await cart.clearCart(req.user._id) });
}

// ---------- Đơn hàng ----------

export async function placeOrder(req, res) {
  const order = await orders.placeOrder(req.user._id, req.body);
  // Tồn kho, số đã bán vừa đổi -> trang khách cập nhật ngay
  await notifyStorefront(TAGS.product);
  // Email xác nhận: không chờ (SMTP có thể chậm vài giây), lỗi email không ảnh hưởng đơn hàng
  sendOrderPlacedEmail(order, req.user).catch(() => {});
  res.status(201).json({ order });
}

export async function listOrders(req, res) {
  const { page, limit } = parseListQuery(req.query, { maxLimit: 50, defaultLimit: 10 });
  res.json(await orders.listOrders(req.user._id, { page, limit }));
}

export async function getOrder(req, res) {
  res.json({ order: await orders.getOrder(req.user._id, req.params.orderNumber) });
}

export async function cancelOrder(req, res) {
  const order = await orders.cancelOrder(req.user._id, req.params.orderNumber, req.body);
  await notifyStorefront(TAGS.product);
  res.json({ order });
}

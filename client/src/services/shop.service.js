import api from "@/lib/api";

// Giỏ hàng, đơn hàng, hồ sơ của user đang đăng nhập (cookie httpOnly tự gửi kèm).

// ---------- Giỏ hàng: mọi hàm trả về toàn bộ giỏ { items, count, subtotal, shippingFee, total, canCheckout } ----------
export async function getCart() {
  const { data } = await api.get("/cart");
  return data.cart;
}
export async function addToCart({ productId, variantId, quantity }) {
  const { data } = await api.post("/cart/items", { productId, variantId, quantity });
  return data.cart;
}
export async function updateCartItem(itemId, quantity) {
  const { data } = await api.patch(`/cart/items/${itemId}`, { quantity });
  return data.cart;
}
// Khách chưa đăng nhập: giỏ ở trình duyệt -> giá, tồn kho mới nhất (cùng định dạng getCart)
export async function previewCart(items) {
  const { data } = await api.post("/cart/preview", { items });
  return data.cart;
}
// Vừa đăng nhập: gộp giỏ ở trình duyệt vào giỏ tài khoản -> { cart, notes }
export async function mergeCart(items) {
  const { data } = await api.post("/cart/merge", { items });
  return data;
}
export async function removeCartItem(itemId) {
  const { data } = await api.delete(`/cart/items/${itemId}`);
  return data.cart;
}

// ---------- Đơn hàng ----------
// -> { order, payUrl?, paymentError? }: đơn MoMo có payUrl để chuyển khách sang trang thanh toán
export async function placeOrder(body) {
  const { data } = await api.post("/orders", body);
  return data;
}
// Thanh toán lại đơn MoMo -> { payUrl }
export async function payOrder(orderNumber) {
  const { data } = await api.post(`/orders/${encodeURIComponent(orderNumber)}/pay`);
  return data;
}
export async function listOrders(params = {}) {
  const { data } = await api.get("/orders", { params });
  return data;
}
export async function getOrder(orderNumber) {
  const { data } = await api.get(`/orders/${encodeURIComponent(orderNumber)}`);
  return data.order;
}
export async function cancelOrder(orderNumber, reason = "") {
  const { data } = await api.post(`/orders/${encodeURIComponent(orderNumber)}/cancel`, { reason });
  return data.order;
}

// ---------- Thanh toán, mã giảm giá ----------
// -> [{ key, label, enabled }]
export async function getPaymentMethods() {
  const { data } = await api.get("/payments/methods");
  return data.methods;
}
// MoMo chuyển khách về /checkout/momo-return?...: gửi lại tham số để server kiểm tra chữ ký
export async function confirmMomoReturn(params) {
  const { data } = await api.post("/payments/momo/return", params);
  return data; // { orderNumber, paid, paymentStatus, orderStatus, message }
}
// Mã công khai đang chạy -> [{ code, description, type, value, maxDiscount, minSubtotal, expiresAt, eligible, discount, reason }]
export async function getAvailableCoupons() {
  const { data } = await api.get("/coupons/available");
  return data.coupons;
}
// -> { coupon: { code, description, type, value, maxDiscount }, discount }
export async function checkCoupon(code) {
  const { data } = await api.post("/coupons/check", { code });
  return data;
}

// ---------- Hồ sơ, sổ địa chỉ ----------
export async function updateProfile({ name, phone }) {
  const { data } = await api.patch("/account/profile", { name, phone });
  return data.user;
}
export async function listAddresses() {
  const { data } = await api.get("/account/addresses");
  return data.addresses;
}
export async function addAddress(body) {
  const { data } = await api.post("/account/addresses", body);
  return data; // { address, addresses }
}
export async function updateAddress(id, body) {
  const { data } = await api.put(`/account/addresses/${id}`, body);
  return data; // { address, addresses }
}
export async function deleteAddress(id) {
  const { data } = await api.delete(`/account/addresses/${id}`);
  return data.addresses;
}
export async function setDefaultAddress(id) {
  const { data } = await api.patch(`/account/addresses/${id}/default`);
  return data.addresses;
}

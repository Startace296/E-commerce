import api from "@/lib/api";

// ---------- Mã giảm giá ----------
export async function adminListCoupons(params = {}) {
  const { data } = await api.get("/admin/coupons", { params });
  return data;
}
export async function adminCreateCoupon(body) {
  const { data } = await api.post("/admin/coupons", body);
  return data.coupon;
}
export async function adminUpdateCoupon(id, body) {
  const { data } = await api.put(`/admin/coupons/${id}`, body);
  return data.coupon;
}
export async function adminSetCouponActive(id, isActive) {
  const { data } = await api.patch(`/admin/coupons/${id}/status`, { isActive });
  return data.coupon;
}
export async function adminDeleteCoupon(id) {
  await api.delete(`/admin/coupons/${id}`);
}

// ---------- Đánh giá ----------
export async function adminListReviews(params = {}) {
  const { data } = await api.get("/admin/reviews", { params });
  return data;
}
export async function adminSetReviewHidden(id, { hidden, reason = "" }) {
  const { data } = await api.patch(`/admin/reviews/${id}/visibility`, { hidden, reason });
  return data.review;
}

// Trả lời đánh giá; text rỗng = xóa câu trả lời -> { _id, reply }
export async function adminReplyReview(id, text) {
  const { data } = await api.put(`/admin/reviews/${id}/reply`, { text });
  return data.review;
}

// Thử hoàn tiền MoMo lại (lần trước thất bại)
export async function adminRetryRefund(orderNumber) {
  const { data } = await api.post(`/admin/orders/${encodeURIComponent(orderNumber)}/refund`);
  return data.order;
}

// Admin quản lý đơn hàng

/** { items, page, limit, total, totalPages, counts: { pending, confirmed, ... } } */
export async function adminListOrders(params = {}) {
  const { data } = await api.get("/admin/orders", { params });
  return data;
}

export async function adminGetOrder(orderNumber) {
  const { data } = await api.get(`/admin/orders/${encodeURIComponent(orderNumber)}`);
  return data.order;
}

export async function adminUpdateOrderStatus(orderNumber, { status, note = "" }) {
  const { data } = await api.patch(`/admin/orders/${encodeURIComponent(orderNumber)}/status`, { status, note });
  return data.order;
}

// ---------- Người dùng ----------

/** { items, page, limit, total, totalPages, counts: { all, active, locked } } */
export async function adminListUsers(params = {}) {
  const { data } = await api.get("/admin/users", { params });
  return data;
}

export async function adminGetUser(id) {
  const { data } = await api.get(`/admin/users/${id}`);
  return data.user;
}

export async function adminSetUserLocked(id, { locked, reason = "" }) {
  const { data } = await api.patch(`/admin/users/${id}/lock`, { locked, reason });
  return data.user;
}

// ---------- Số liệu tổng quan ----------

/** { period, totals, ordersByStatus, revenueByMonth: [{ month: "2026-01", revenue, orders }], topProducts } */
export async function adminGetStats(months = 12) {
  const { data } = await api.get("/admin/stats", { params: { months } });
  return data;
}

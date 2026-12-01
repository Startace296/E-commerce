import api from "@/lib/api";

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

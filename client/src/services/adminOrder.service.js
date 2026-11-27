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

// Trạng thái đơn hàng (khớp server/src/models/order/Order.js)
export const ORDER_STATUS = {
  pending: { label: "Chờ xác nhận", tone: "bg-amber-100 text-amber-800" },
  confirmed: { label: "Đã xác nhận", tone: "bg-sky-100 text-sky-800" },
  shipping: { label: "Đang giao", tone: "bg-indigo-100 text-indigo-800" },
  delivered: { label: "Đã giao", tone: "bg-emerald-100 text-emerald-800" },
  cancelled: { label: "Đã hủy", tone: "bg-zinc-200 text-zinc-700" },
};

export const PAYMENT_METHODS = { cod: "Thanh toán khi nhận hàng (COD)", momo: "Ví MoMo / thẻ ATM qua MoMo" };

// Trạng thái thanh toán (khớp PAYMENT_STATUSES ở server)
export const PAYMENT_STATUS = {
  unpaid: { label: "Chưa thanh toán", tone: "bg-zinc-100 text-zinc-700" },
  paid: { label: "Đã thanh toán", tone: "bg-emerald-100 text-emerald-800" },
  refunded: { label: "Đã hoàn tiền", tone: "bg-sky-100 text-sky-800" },
  refund_failed: { label: "Hoàn tiền thất bại", tone: "bg-red-100 text-red-700" },
};

// Đơn MoMo đang chờ khách thanh toán (còn hạn)
export const awaitingPayment = (order, now = Date.now()) =>
  order.paymentMethod === "momo" &&
  order.status === "pending" &&
  (order.payment?.status ?? order.paymentStatus) === "unpaid" &&
  (!order.payment?.expiresAt || new Date(order.payment.expiresAt).getTime() > now);

// Khách chỉ tự hủy được khi đơn chưa được xác nhận
export const canCancel = (status) => status === "pending";

export const statusLabel = (status) => ORDER_STATUS[status]?.label ?? status;

const dateTime = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short" });
export const formatDateTime = (value) => (value ? dateTime.format(new Date(value)) : "—");

export const formatAddress = (a) => (a ? [a.street, a.ward, a.district, a.province].filter(Boolean).join(", ") : "");

// Admin chuyển trạng thái (khớp ORDER_TRANSITIONS ở server). Hủy trước "Đã giao" thì hoàn kho.
export const ORDER_TRANSITIONS = {
  pending: ["confirmed", "shipping", "cancelled"],
  confirmed: ["shipping", "cancelled"],
  shipping: ["delivered", "cancelled"],
  delivered: [],
  cancelled: [],
};

// Nút hành động của admin theo trạng thái đích
export const STATUS_ACTIONS = {
  confirmed: "Xác nhận đơn",
  shipping: "Bắt đầu giao hàng",
  delivered: "Đã giao thành công",
  cancelled: "Hủy đơn",
};

export const ACTOR_LABELS = { customer: "Khách hàng", admin: "Cửa hàng", system: "Hệ thống" };

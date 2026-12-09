"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import OrderStatusBadge from "@/components/orders/OrderStatusBadge";
import CatalogImage from "@/components/ui/CatalogImage";
import { adminGetOrder, adminRetryRefund, adminUpdateOrderStatus } from "@/services/adminOrder.service";
import { PaymentStatusBadge } from "@/components/orders/OrderDetail";
import { parseApiError } from "@/lib/api";
import { formatPrice } from "@/lib/format";
import {
  ACTOR_LABELS,
  formatAddress,
  formatDateTime,
  ORDER_TRANSITIONS,
  PAYMENT_METHODS,
  STATUS_ACTIONS,
  statusLabel,
} from "@/lib/orders";

// Chi tiết đơn cho admin + các nút chuyển trạng thái hợp lệ. Hủy đơn cần xác nhận, hoàn kho.
export default function AdminOrderDetail() {
  const { orderNumber } = useParams();
  const [order, setOrder] = useState(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let cancelled = false;
    adminGetOrder(orderNumber)
      .then((o) => !cancelled && setOrder(o))
      .catch((err) => !cancelled && setError(parseApiError(err).message));
    return () => {
      cancelled = true;
    };
  }, [orderNumber]);

  const change = async (status) => {
    if (
      status === "cancelled" &&
      !window.confirm(
        `Hủy đơn ${order.orderNumber}? Hàng sẽ được hoàn lại kho và khách nhận email thông báo.${
          order.payment?.status === "paid" && order.paymentMethod === "momo" ? " Khách đã thanh toán MoMo: tiền sẽ được hoàn tự động." : ""
        }`
      )
    ) {
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const updated = await adminUpdateOrderStatus(order.orderNumber, { status, note: note.trim() });
      setOrder(updated);
      setNote("");
      setNotice(`Đã chuyển sang "${statusLabel(status)}"`);
    } catch (err) {
      setError(parseApiError(err).message);
      // Trạng thái có thể vừa đổi (khách hủy, admin khác xử lý): tải lại để hiện đúng
      adminGetOrder(order.orderNumber).then(setOrder).catch(() => {});
    } finally {
      setBusy(false);
    }
  };

  if (!order) {
    return error ? (
      <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
        {error}
      </p>
    ) : (
      <div className="h-96 animate-pulse rounded-xl bg-zinc-100" aria-busy="true" />
    );
  }

  const a = order.shippingAddress;
  const isMomo = order.paymentMethod === "momo";
  const paymentStatus = order.payment?.status ?? "unpaid";
  // Đơn MoMo chưa thanh toán: chỉ hủy được (server cũng chặn), các bước khác chờ khách trả tiền
  const unpaidMomo = isMomo && order.status === "pending" && paymentStatus === "unpaid";
  const next = (ORDER_TRANSITIONS[order.status] ?? []).filter((s) => !unpaidMomo || s === "cancelled");

  const retryRefund = async () => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const updated = await adminRetryRefund(order.orderNumber);
      setOrder(updated);
      setNotice(updated.payment?.status === "refunded" ? "Đã hoàn tiền qua MoMo" : "Hoàn tiền vẫn chưa thành công");
    } catch (err) {
      setError(parseApiError(err).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/admin/orders" className="text-sm text-zinc-500 hover:text-rose-600">
            ← Danh sách đơn hàng
          </Link>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">
            Đơn <span className="font-mono">{order.orderNumber}</span>
          </h1>
          <p className="text-sm text-zinc-500">Đặt lúc {formatDateTime(order.createdAt)}</p>
        </div>
        <OrderStatusBadge status={order.status} />
      </div>

      {notice && (
        <p role="status" className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      )}

      {unpaidMomo && (
        <p role="note" className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Đơn đang chờ khách thanh toán MoMo (hạn {formatDateTime(order.payment?.expiresAt)}). Chỉ xác nhận được sau khi khách thanh toán; quá hạn đơn tự hủy.
        </p>
      )}
      {paymentStatus === "refund_failed" && (
        <section className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm" aria-label="Hoàn tiền">
          <p className="font-semibold text-red-800">Hoàn tiền MoMo thất bại</p>
          <p className="mt-1 text-red-800">{order.payment.lastError}</p>
          <p className="mt-1 text-xs text-red-700">
            Thử lại, hoặc hoàn tiền thủ công trên trang MoMo Business theo mã giao dịch {order.payment.transId}.
          </p>
          <button
            type="button"
            onClick={retryRefund}
            disabled={busy}
            className="mt-3 rounded-lg bg-red-600 px-4 py-2 font-semibold text-white hover:bg-red-700 disabled:opacity-50"
          >
            Thử hoàn tiền lại
          </button>
        </section>
      )}

      {next.length > 0 && (
        <section className="rounded-xl border border-rose-200 bg-rose-50/40 p-4" aria-label="Xử lý đơn hàng">
          <label htmlFor="status-note" className="text-sm font-medium">
            Ghi chú (không bắt buộc, khách xem được; khi hủy là lý do hủy)
          </label>
          <input
            id="status-note"
            value={note}
            maxLength={300}
            onChange={(e) => setNote(e.target.value)}
            className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
          />
          <div className="mt-3 flex flex-wrap gap-2">
            {next.map((s) => (
              <button
                key={s}
                type="button"
                disabled={busy}
                onClick={() => change(s)}
                className={`rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50 ${
                  s === "cancelled" ? "border border-red-300 bg-white text-red-700 hover:bg-red-50" : "bg-rose-600 text-white hover:bg-rose-700"
                }`}
              >
                {STATUS_ACTIONS[s]}
              </button>
            ))}
          </div>
        </section>
      )}

      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <section className="rounded-xl border border-zinc-200 bg-white px-5">
          <ul className="divide-y divide-zinc-100">
            {order.items.map((item, i) => (
              <li key={i} className="flex gap-4 py-4 text-sm" data-testid="admin-order-item">
                <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-zinc-200 bg-zinc-50">
                  {item.image && <CatalogImage src={item.image} alt="" fill sizes="56px" className="object-cover" />}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{item.name}</p>
                  <p className="text-xs text-zinc-500">
                    {item.variantName} · SKU {item.sku}
                  </p>
                  <p className="text-zinc-600">
                    {formatPrice(item.price)} × {item.quantity}
                  </p>
                </div>
                <p className="font-semibold">{formatPrice(item.lineTotal)}</p>
              </li>
            ))}
          </ul>
          <dl className="space-y-1 border-t border-zinc-200 py-4 text-sm">
            <div className="flex justify-between">
              <dt className="text-zinc-600">Tạm tính</dt>
              <dd>{formatPrice(order.subtotal)}</dd>
            </div>
            {order.discount > 0 && (
              <div className="flex justify-between text-emerald-700">
                <dt>Giảm giá{order.coupon?.code ? ` (${order.coupon.code})` : ""}</dt>
                <dd>-{formatPrice(order.discount)}</dd>
              </div>
            )}
            <div className="flex justify-between">
              <dt className="text-zinc-600">Phí giao hàng</dt>
              <dd>{order.shippingFee === 0 ? "Miễn phí" : formatPrice(order.shippingFee)}</dd>
            </div>
            <div className="flex justify-between text-base font-semibold">
              <dt>{isMomo ? "Tổng cộng" : "Tổng cộng (thu khi giao)"}</dt>
              <dd className="text-rose-700">{formatPrice(order.total)}</dd>
            </div>
          </dl>
        </section>

        <aside className="flex flex-col gap-4 text-sm">
          <section className="rounded-xl border border-zinc-200 bg-white p-5">
            <h2 className="font-semibold">Khách hàng</h2>
            <p className="mt-1">{order.user?.name ?? "(tài khoản đã xóa)"}</p>
            {order.user?.email && <p className="text-zinc-600">{order.user.email}</p>}
            <h2 className="mt-4 font-semibold">Giao tới</h2>
            <p className="mt-1 font-medium">
              {a.fullName} · {a.phone}
            </p>
            <p className="text-zinc-600">{formatAddress(a)}</p>
            <h2 className="mt-4 font-semibold">Thanh toán</h2>
            <p className="text-zinc-600">{PAYMENT_METHODS[order.paymentMethod] ?? order.paymentMethod}</p>
            <p className="mt-1" data-testid="admin-payment-status">
              <PaymentStatusBadge status={paymentStatus} />
            </p>
            {order.payment?.transId && (
              <p className="mt-1 text-xs text-zinc-500">
                Mã giao dịch MoMo: <span className="font-mono">{order.payment.transId}</span>
                {order.payment.paidAt ? ` · ${formatDateTime(order.payment.paidAt)}` : ""}
              </p>
            )}
            {order.note && (
              <>
                <h2 className="mt-4 font-semibold">Ghi chú của khách</h2>
                <p className="whitespace-pre-line text-zinc-600">{order.note}</p>
              </>
            )}
          </section>
          <section className="rounded-xl border border-zinc-200 bg-white p-5">
            <h2 className="font-semibold">Lịch sử</h2>
            <ol className="mt-3 flex flex-col gap-2">
              {order.statusHistory.map((h, i) => (
                <li key={i}>
                  <span className="font-medium">{statusLabel(h.status)}</span>
                  <span className="block text-xs text-zinc-500">
                    {formatDateTime(h.at)} · {ACTOR_LABELS[h.by] ?? h.by}
                    {h.note ? ` · ${h.note}` : ""}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        </aside>
      </div>
    </div>
  );
}

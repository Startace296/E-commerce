"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import CatalogImage from "@/components/ui/CatalogImage";
import OrderStatusBadge from "./OrderStatusBadge";
import { cancelOrder, getOrder } from "@/services/shop.service";
import { parseApiError } from "@/lib/api";
import { formatPrice } from "@/lib/format";
import { productUrl } from "@/lib/catalog";
import { canCancel, formatAddress, formatDateTime, PAYMENT_METHODS, statusLabel } from "@/lib/orders";

export default function OrderDetail() {
  const { orderNumber } = useParams();
  const [order, setOrder] = useState(null);
  const [error, setError] = useState("");
  const [cancelling, setCancelling] = useState(false);
  const [showCancel, setShowCancel] = useState(false);
  const [reason, setReason] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let cancelled = false;
    getOrder(orderNumber)
      .then((o) => !cancelled && setOrder(o))
      .catch((err) => !cancelled && setError(parseApiError(err).message));
    return () => {
      cancelled = true;
    };
  }, [orderNumber]);

  const onCancel = async () => {
    setCancelling(true);
    setError("");
    try {
      setOrder(await cancelOrder(order.orderNumber, reason.trim()));
      setShowCancel(false);
      setNotice("Đã hủy đơn hàng.");
    } catch (err) {
      setError(parseApiError(err).message);
      // Trạng thái đơn có thể vừa đổi (vd. shop đã xác nhận): tải lại để hiện đúng
      getOrder(orderNumber).then(setOrder).catch(() => {});
    } finally {
      setCancelling(false);
    }
  };

  if (!order) {
    return error ? (
      <div className="rounded-xl border border-zinc-200 bg-white p-10 text-center">
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
        <Link href="/orders" className="mt-4 inline-block text-sm font-medium text-rose-600 hover:underline">
          ← Đơn hàng của tôi
        </Link>
      </div>
    ) : (
      <div className="h-96 animate-pulse rounded-xl bg-zinc-100" aria-busy="true" />
    );
  }

  const a = order.shippingAddress;
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/orders" className="text-sm text-zinc-500 hover:text-rose-600">
            ← Đơn hàng của tôi
          </Link>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">
            Đơn hàng <span className="font-mono">{order.orderNumber}</span>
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

      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <section className="rounded-xl border border-zinc-200 bg-white px-5">
          <ul className="divide-y divide-zinc-100">
            {order.items.map((item, i) => (
              <li key={i} className="flex gap-4 py-4" data-testid="order-item">
                <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-zinc-200 bg-zinc-50">
                  {item.image && <CatalogImage src={item.image} alt="" fill sizes="64px" className="object-cover" />}
                </div>
                <div className="min-w-0 flex-1 text-sm">
                  <Link href={productUrl(item.slug)} className="line-clamp-2 font-medium hover:text-rose-700">
                    {item.name}
                  </Link>
                  <p className="text-xs text-zinc-500">
                    {item.variantName} · SKU {item.sku}
                  </p>
                  <p className="mt-1 text-zinc-600">
                    {formatPrice(item.price)} × {item.quantity}
                  </p>
                </div>
                <p className="shrink-0 text-sm font-semibold">{formatPrice(item.lineTotal)}</p>
              </li>
            ))}
          </ul>
          <dl className="space-y-1.5 border-t border-zinc-200 py-4 text-sm">
            <div className="flex justify-between">
              <dt className="text-zinc-600">Tạm tính</dt>
              <dd>{formatPrice(order.subtotal)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-zinc-600">Phí giao hàng</dt>
              <dd>{order.shippingFee === 0 ? "Miễn phí" : formatPrice(order.shippingFee)}</dd>
            </div>
            <div className="flex justify-between text-base font-semibold">
              <dt>Tổng cộng</dt>
              <dd className="text-rose-700" data-testid="order-total">
                {formatPrice(order.total)}
              </dd>
            </div>
          </dl>
        </section>

        <aside className="flex flex-col gap-4">
          <section className="rounded-xl border border-zinc-200 bg-white p-5 text-sm">
            <h2 className="font-semibold">Giao tới</h2>
            <p className="mt-2 font-medium">
              {a.fullName} · {a.phone}
            </p>
            <p className="text-zinc-600">{formatAddress(a)}</p>
            <h2 className="mt-4 font-semibold">Thanh toán</h2>
            <p className="mt-1 text-zinc-600">{PAYMENT_METHODS[order.paymentMethod] ?? order.paymentMethod}</p>
            {order.note && (
              <>
                <h2 className="mt-4 font-semibold">Ghi chú</h2>
                <p className="mt-1 whitespace-pre-line text-zinc-600">{order.note}</p>
              </>
            )}
          </section>

          <section className="rounded-xl border border-zinc-200 bg-white p-5 text-sm">
            <h2 className="font-semibold">Lịch sử đơn hàng</h2>
            <ol className="mt-3 flex flex-col gap-2">
              {order.statusHistory.map((h, i) => (
                <li key={i} className="flex gap-2">
                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-rose-400" aria-hidden />
                  <span>
                    <span className="font-medium">{statusLabel(h.status)}</span>
                    <span className="block text-xs text-zinc-500">
                      {formatDateTime(h.at)}
                      {h.note ? ` · ${h.note}` : ""}
                    </span>
                  </span>
                </li>
              ))}
            </ol>
          </section>

          {canCancel(order.status) && (
            <section className="rounded-xl border border-zinc-200 bg-white p-5 text-sm">
              {!showCancel ? (
                <button
                  type="button"
                  onClick={() => setShowCancel(true)}
                  className="w-full rounded-lg border border-red-300 px-4 py-2 font-medium text-red-700 hover:bg-red-50"
                >
                  Hủy đơn hàng
                </button>
              ) : (
                <div className="flex flex-col gap-3">
                  <label htmlFor="cancel-reason" className="font-medium">
                    Lý do hủy (không bắt buộc)
                  </label>
                  <textarea
                    id="cancel-reason"
                    rows={2}
                    maxLength={300}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    className="rounded-lg border border-zinc-300 px-3 py-2"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={onCancel}
                      disabled={cancelling}
                      className="flex-1 rounded-lg bg-red-600 px-4 py-2 font-medium text-white hover:bg-red-700 disabled:opacity-60"
                    >
                      {cancelling ? "Đang hủy..." : "Xác nhận hủy đơn"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowCancel(false)}
                      disabled={cancelling}
                      className="rounded-lg px-4 py-2 text-zinc-600 hover:bg-zinc-100"
                    >
                      Không
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}
          {order.status === "cancelled" && order.cancelReason && (
            <p className="text-xs text-zinc-500">Lý do hủy: {order.cancelReason}</p>
          )}
        </aside>
      </div>
    </div>
  );
}

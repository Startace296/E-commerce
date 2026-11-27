"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { getOrder } from "@/services/shop.service";
import { parseApiError } from "@/lib/api";
import { formatPrice } from "@/lib/format";
import { formatAddress, PAYMENT_METHODS } from "@/lib/orders";

// /checkout/success?order=DH... : cảm ơn + tóm tắt đơn vừa đặt (đọc lại từ server, không tin URL)
export default function OrderSuccess() {
  const orderNumber = useSearchParams().get("order") || "";
  const [order, setOrder] = useState(null);
  const [error, setError] = useState(orderNumber ? "" : "Không tìm thấy mã đơn hàng");

  useEffect(() => {
    if (!orderNumber) return undefined;
    let cancelled = false;
    getOrder(orderNumber)
      .then((o) => !cancelled && setOrder(o))
      .catch((err) => !cancelled && setError(parseApiError(err).message));
    return () => {
      cancelled = true;
    };
  }, [orderNumber]);

  if (error) {
    return (
      <div className="rounded-xl border border-zinc-200 bg-white p-10 text-center">
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
        <Link href="/orders" className="mt-4 inline-block text-sm font-medium text-rose-600 hover:underline">
          Xem đơn hàng của tôi
        </Link>
      </div>
    );
  }
  if (!order) return <div className="h-80 animate-pulse rounded-xl bg-zinc-100" aria-busy="true" />;

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-8 text-center">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-2xl text-emerald-700" aria-hidden>
        ✓
      </div>
      <h1 className="mt-4 text-2xl font-semibold tracking-tight">Đặt hàng thành công!</h1>
      <p className="mt-2 text-sm text-zinc-600">
        Cảm ơn bạn đã mua sắm. Chúng tôi sẽ liên hệ xác nhận đơn hàng sớm nhất.
      </p>

      <dl className="mx-auto mt-6 max-w-md divide-y divide-zinc-100 rounded-xl border border-zinc-200 text-left text-sm">
        {[
          ["Mã đơn hàng", <span key="n" className="font-mono font-semibold" data-testid="order-number">{order.orderNumber}</span>],
          ["Tổng tiền", <span key="t" className="font-semibold text-rose-700">{formatPrice(order.total)}</span>],
          ["Thanh toán", PAYMENT_METHODS[order.paymentMethod] ?? order.paymentMethod],
          ["Giao tới", `${order.shippingAddress.fullName} · ${order.shippingAddress.phone}, ${formatAddress(order.shippingAddress)}`],
        ].map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4 px-4 py-2.5">
            <dt className="shrink-0 text-zinc-500">{label}</dt>
            <dd className="text-right">{value}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link
          href={`/orders/${order.orderNumber}`}
          className="rounded-lg bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-rose-700"
        >
          Xem chi tiết đơn hàng
        </Link>
        <Link href="/products" className="rounded-lg border border-zinc-300 px-5 py-2.5 text-sm font-semibold hover:border-rose-300">
          Tiếp tục mua sắm
        </Link>
      </div>
    </div>
  );
}

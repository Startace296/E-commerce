"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import CatalogImage from "@/components/ui/CatalogImage";
import OrderStatusBadge from "./OrderStatusBadge";
import { listOrders } from "@/services/shop.service";
import { parseApiError } from "@/lib/api";
import { formatPrice } from "@/lib/format";
import { formatDateTime } from "@/lib/orders";

const PAGE_SIZE = 10;

// Lịch sử đơn hàng: mới nhất trước, "Xem thêm" để tải trang tiếp
export default function OrderList() {
  const [orders, setOrders] = useState([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    listOrders({ page, limit: PAGE_SIZE })
      .then((data) => {
        if (cancelled) return;
        setOrders((prev) => (page === 1 ? data.items : [...prev, ...data.items]));
        setTotalPages(data.totalPages);
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(parseApiError(err).message);
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [page]);

  if (error && !orders.length) {
    return (
      <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
        {error}
      </p>
    );
  }
  if (loading && !orders.length) return <div className="h-64 animate-pulse rounded-xl bg-zinc-100" aria-busy="true" />;

  if (!orders.length) {
    return (
      <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-12 text-center">
        <p className="font-medium text-zinc-800">Bạn chưa có đơn hàng nào</p>
        <Link href="/products" className="mt-4 inline-block rounded-lg bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-rose-700">
          Bắt đầu mua sắm
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col gap-3">
        {orders.map((o) => (
          <li key={o._id}>
            <Link
              href={`/orders/${o.orderNumber}`}
              className="block rounded-xl border border-zinc-200 bg-white p-4 transition hover:border-rose-300"
              data-testid="order-row"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm">
                  <span className="font-mono font-semibold">{o.orderNumber}</span>
                  <span className="ml-2 text-zinc-500">{formatDateTime(o.createdAt)}</span>
                </div>
                <span className="flex flex-wrap items-center gap-1.5">
                  {o.paymentMethod === "momo" && o.status === "pending" && o.paymentStatus === "unpaid" && (
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800">Chờ thanh toán</span>
                  )}
                  <OrderStatusBadge status={o.status} />
                </span>
              </div>
              <div className="mt-3 flex items-center gap-2">
                {o.preview.map((p, i) => (
                  <div key={i} className="relative h-12 w-12 overflow-hidden rounded-md border border-zinc-200 bg-zinc-50" title={`${p.name} (${p.variantName}) x${p.quantity}`}>
                    {p.image && <CatalogImage src={p.image} alt="" fill sizes="48px" className="object-cover" />}
                  </div>
                ))}
                {o.moreItems > 0 && <span className="text-xs text-zinc-500">+{o.moreItems}</span>}
                <div className="ml-auto text-right text-sm">
                  <p className="text-zinc-500">{o.itemCount} sản phẩm</p>
                  <p className="font-semibold text-rose-700">{formatPrice(o.total)}</p>
                </div>
              </div>
            </Link>
          </li>
        ))}
      </ul>
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
      {page < totalPages && (
        <button
          type="button"
          onClick={() => {
            setLoading(true);
            setPage((p) => p + 1);
          }}
          disabled={loading}
          className="self-center rounded-lg border border-zinc-300 px-5 py-2 text-sm font-medium hover:bg-zinc-50 disabled:opacity-50"
        >
          {loading ? "Đang tải..." : "Xem thêm đơn hàng"}
        </button>
      )}
    </div>
  );
}

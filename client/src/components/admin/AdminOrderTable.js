"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import OrderStatusBadge from "@/components/orders/OrderStatusBadge";
import { adminListOrders } from "@/services/adminOrder.service";
import { parseApiError } from "@/lib/api";
import { formatPrice } from "@/lib/format";
import { formatDateTime, ORDER_STATUS } from "@/lib/orders";

const PAGE_SIZE = 20;
const TABS = [{ key: "", label: "Tất cả" }, ...Object.entries(ORDER_STATUS).map(([key, s]) => ({ key, label: s.label }))];

// Danh sách đơn cho admin: tab theo trạng thái (có số đơn), tìm theo mã / tên / SĐT / email, phân trang.
// ?status=pending trên URL (vd. từ thẻ "Đơn chờ xác nhận" ở trang tổng quan) chọn sẵn tab.
export default function AdminOrderTable() {
  const initialStatus = useSearchParams().get("status") || "";
  const [status, setStatus] = useState(ORDER_STATUS[initialStatus] ? initialStatus : "");
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    adminListOrders({ page, limit: PAGE_SIZE, ...(status && { status }), ...(search && { q: search }) })
      .then((d) => {
        if (cancelled) return;
        setData(d);
        setError("");
      })
      .catch((err) => !cancelled && setError(parseApiError(err).message));
    return () => {
      cancelled = true;
    };
  }, [status, search, page]);

  const countOf = (key) => (key ? data?.counts?.[key] : data && Object.values(data.counts).reduce((a, b) => a + b, 0));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-1 border-b border-zinc-200" role="tablist" aria-label="Lọc theo trạng thái">
        {TABS.map((t) => (
          <button
            key={t.key || "all"}
            type="button"
            role="tab"
            aria-selected={status === t.key}
            onClick={() => {
              setStatus(t.key);
              setPage(1);
            }}
            className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${
              status === t.key ? "border-rose-600 text-rose-700" : "border-transparent text-zinc-500 hover:text-zinc-800"
            }`}
          >
            {t.label}
            {data && (
              <span
                className={`ml-1.5 rounded-full px-1.5 text-xs ${
                  t.key === "pending" && countOf(t.key) > 0 ? "bg-amber-100 text-amber-800" : "bg-zinc-100 text-zinc-600"
                }`}
              >
                {countOf(t.key)}
              </span>
            )}
          </button>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          setSearch(q.trim());
          setPage(1);
        }}
        className="flex gap-2"
        role="search"
      >
        <label htmlFor="order-search" className="sr-only">
          Tìm đơn hàng
        </label>
        <input
          id="order-search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Mã đơn, tên / SĐT người nhận, email khách"
          className="w-full max-w-md rounded-lg border border-zinc-300 px-3 py-2 text-sm"
        />
        <button type="submit" className="rounded-lg border border-zinc-300 px-4 py-2 text-sm hover:bg-zinc-50">
          Tìm
        </button>
      </form>

      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="bg-zinc-50 text-left text-xs font-medium uppercase tracking-wide text-zinc-500">
            <tr>
              <th className="px-4 py-3">Mã đơn</th>
              <th className="px-4 py-3">Ngày đặt</th>
              <th className="px-4 py-3">Người nhận</th>
              <th className="px-4 py-3 text-right">Số SP</th>
              <th className="px-4 py-3 text-right">Tổng tiền</th>
              <th className="px-4 py-3">Trạng thái</th>
            </tr>
          </thead>
          <tbody>
            {!data && !error && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-zinc-400">
                  Đang tải...
                </td>
              </tr>
            )}
            {data?.items.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-zinc-500">
                  Không có đơn hàng nào
                </td>
              </tr>
            )}
            {data?.items.map((o) => (
              <tr key={o._id} className="border-t border-zinc-100 hover:bg-zinc-50" data-testid="admin-order-row">
                <td className="px-4 py-3">
                  <Link href={`/admin/orders/${o.orderNumber}`} className="font-mono font-semibold text-rose-700 hover:underline">
                    {o.orderNumber}
                  </Link>
                </td>
                <td className="px-4 py-3 text-zinc-600">{formatDateTime(o.createdAt)}</td>
                <td className="px-4 py-3">
                  <p className="font-medium">{o.recipient.fullName}</p>
                  <p className="text-xs text-zinc-500">
                    {o.recipient.phone}
                    {o.customer?.email ? ` · ${o.customer.email}` : ""}
                  </p>
                </td>
                <td className="px-4 py-3 text-right tabular-nums">{o.itemCount}</td>
                <td className="px-4 py-3 text-right font-semibold tabular-nums">{formatPrice(o.total)}</td>
                <td className="px-4 py-3">
                  <OrderStatusBadge status={o.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {data?.totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 text-sm">
          <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded-lg border border-zinc-300 px-3 py-1.5 disabled:opacity-40">
            ← Trước
          </button>
          <span>
            Trang {page} / {data.totalPages}
          </span>
          <button
            type="button"
            disabled={page >= data.totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="rounded-lg border border-zinc-300 px-3 py-1.5 disabled:opacity-40"
          >
            Sau →
          </button>
        </div>
      )}
    </div>
  );
}

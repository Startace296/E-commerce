"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import OrderStatusBadge from "@/components/orders/OrderStatusBadge";
import Pagination from "./Pagination";
import { adminListOrders } from "@/services/adminOrder.service";
import { parseApiError } from "@/lib/api";
import { formatPrice } from "@/lib/format";
import { formatDateTime, ORDER_STATUS } from "@/lib/orders";

const PAGE_SIZES = [20, 50, 100];
const SEARCH_DELAY = 350;
const TABS = [{ key: "", label: "Tất cả" }, ...Object.entries(ORDER_STATUS).map(([key, s]) => ({ key, label: s.label }))];

// Đọc bộ lọc từ URL (?status=&q=&page=&limit=): giá trị lạ thì về mặc định
function queryFromUrl(params) {
  const int = (v) => Number.parseInt(v, 10);
  const status = params.get("status");
  return {
    status: ORDER_STATUS[status] ? status : "",
    q: (params.get("q") || "").trim(),
    page: int(params.get("page")) > 0 ? int(params.get("page")) : 1,
    limit: PAGE_SIZES.includes(int(params.get("limit"))) ? int(params.get("limit")) : PAGE_SIZES[0],
  };
}

/**
 * Danh sách đơn cho admin: tab theo trạng thái (có số đơn), tìm theo mã / tên / SĐT / email, phân trang.
 * Bộ lọc nằm trên URL (giống trang người dùng): tải lại trang, nút Back, gửi link đều giữ nguyên;
 * ?status=pending (vd. từ thẻ "Đơn chờ xác nhận" ở trang tổng quan) chọn sẵn tab.
 */
export default function AdminOrderTable() {
  const query = queryFromUrl(useSearchParams());
  const { status, q: search, page, limit } = query;
  const queryKey = JSON.stringify(query);

  const [q, setQ] = useState(search);
  const [syncedSearch, setSyncedSearch] = useState(search);
  const [result, setResult] = useState(null); // { key, data }
  const [error, setError] = useState("");
  const timer = useRef(null);
  const tableRef = useRef(null);

  // URL đổi từ bên ngoài (Back / Forward, link) -> ô tìm theo URL; đang gõ dở thì giữ nguyên
  if (search !== syncedSearch) {
    setSyncedSearch(search);
    if (q.trim() !== search) setQ(search);
  }

  // Ghi bộ lọc lên URL (Next.js đồng bộ history API với useSearchParams). Đổi bộ lọc thì về trang 1.
  const update = useCallback((changes, { replace = false } = {}) => {
    const params = new URLSearchParams(window.location.search);
    for (const [key, value] of Object.entries({ page: 1, ...changes })) {
      const isDefault = value === "" || (key === "page" && value === 1) || (key === "limit" && value === PAGE_SIZES[0]);
      if (isDefault) params.delete(key);
      else params.set(key, String(value));
    }
    const qs = params.toString();
    const url = `${window.location.pathname}${qs ? `?${qs}` : ""}`;
    if (replace) window.history.replaceState(null, "", url);
    else window.history.pushState(null, "", url);
  }, []);

  useEffect(() => () => clearTimeout(timer.current), []);

  useEffect(() => {
    let cancelled = false;
    adminListOrders({ page, limit, ...(status && { status }), ...(search && { q: search }) })
      .then((d) => {
        if (cancelled) return;
        setResult({ key: queryKey, data: d });
        setError("");
      })
      .catch((err) => !cancelled && setError(parseApiError(err).message));
    return () => {
      cancelled = true;
    };
  }, [queryKey, page, limit, status, search]);

  const data = result?.data;
  // Đang tải bộ lọc mới: giữ bảng cũ (làm mờ) thay vì nháy "Đang tải..."
  const loading = !error && result?.key !== queryKey;
  const countOf = (key) => (key ? data?.counts?.[key] : data && Object.values(data.counts).reduce((a, b) => a + b, 0));

  const runSearch = (value, opts) => {
    clearTimeout(timer.current);
    if (value.trim() !== search) update({ q: value.trim() }, opts);
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-1 border-b border-zinc-200" role="tablist" aria-label="Lọc theo trạng thái">
        {TABS.map((t) => (
          <button
            key={t.key || "all"}
            type="button"
            role="tab"
            aria-selected={status === t.key}
            onClick={() => t.key !== status && update({ status: t.key })}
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
          runSearch(q);
        }}
        className="flex gap-2"
        role="search"
      >
        <label htmlFor="order-search" className="sr-only">
          Tìm đơn hàng
        </label>
        <input
          id="order-search"
          type="search"
          value={q}
          onChange={(e) => {
            const value = e.target.value;
            setQ(value);
            clearTimeout(timer.current);
            timer.current = setTimeout(() => runSearch(value, { replace: true }), SEARCH_DELAY);
          }}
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

      <div
        ref={tableRef}
        className={`overflow-x-auto rounded-xl border border-zinc-200 bg-white transition-opacity ${loading && data ? "opacity-50" : ""}`}
        aria-busy={loading}
      >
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
                  <span className="flex flex-wrap items-center gap-1.5">
                    <OrderStatusBadge status={o.status} />
                    {o.paymentMethod === "momo" && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                          o.paymentStatus === "paid" ? "bg-emerald-50 text-emerald-700" : "bg-zinc-100 text-zinc-600"
                        }`}
                      >
                        MoMo{o.paymentStatus === "paid" ? " · đã trả" : o.paymentStatus === "unpaid" ? " · chưa trả" : ""}
                      </span>
                    )}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {data && (
        // Số trang / tổng lấy từ CÙNG lần tải: đang tải trang mới thì vẫn hiện đúng số liệu của bảng đang thấy
        <Pagination
          page={data.page ?? page}
          totalPages={data.totalPages}
          total={data.total}
          limit={data.limit ?? limit}
          pageSizes={PAGE_SIZES}
          label="đơn hàng"
          onPage={(p) => {
            update({ page: p });
            tableRef.current?.scrollIntoView?.({ block: "nearest" });
          }}
          onLimit={(n) => update({ limit: n })}
        />
      )}
    </div>
  );
}

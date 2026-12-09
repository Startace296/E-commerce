"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { adminListUsers } from "@/services/adminOrder.service";
import { parseApiError } from "@/lib/api";
import { formatPrice } from "@/lib/format";
import Pagination from "./Pagination";

const PAGE_SIZES = [20, 50, 100];
const TABS = [
  { key: "", label: "Tất cả", count: "all" },
  { key: "active", label: "Đang hoạt động", count: "active" },
  { key: "locked", label: "Đã khóa", count: "locked" },
];

export function UserStatusBadge({ locked }) {
  return locked ? (
    <span className="inline-block rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-medium text-red-700">Đã khóa</span>
  ) : (
    <span className="inline-block rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-800">Hoạt động</span>
  );
}

const STATUS_KEYS = TABS.map((t) => t.key);
const ROLE_KEYS = ["", "user", "admin"];
const SEARCH_DELAY = 350;

// Đọc bộ lọc từ URL (?status=&role=&q=&page=&limit=): giá trị lạ thì về mặc định
function queryFromUrl(params) {
  const int = (v) => Number.parseInt(v, 10);
  return {
    status: STATUS_KEYS.includes(params.get("status")) ? params.get("status") : "",
    role: ROLE_KEYS.includes(params.get("role")) ? params.get("role") : "",
    q: (params.get("q") || "").trim(),
    page: int(params.get("page")) > 0 ? int(params.get("page")) : 1,
    limit: PAGE_SIZES.includes(int(params.get("limit"))) ? int(params.get("limit")) : PAGE_SIZES[0],
  };
}

/**
 * Danh sách người dùng: tab trạng thái (kèm số lượng), lọc vai trò, tìm tên / email / SĐT, phân trang.
 * Lọc, tìm, phân trang đều làm ở server. Bộ lọc nằm trên URL: tải lại trang, nút Back, gửi link
 * cho người khác đều giữ nguyên. Gõ tìm kiếm thì tự tìm sau một nhịp (không gọi API mỗi phím).
 */
export default function AdminUserTable() {
  const query = queryFromUrl(useSearchParams());
  const { status, role, q: search, page, limit } = query;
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

  // Ghi bộ lọc lên URL. Next.js đồng bộ history.pushState / replaceState với useSearchParams.
  // Đổi bộ lọc thì về trang 1. Gõ tìm kiếm dùng replace để không tạo một mục lịch sử mỗi lần gõ.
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
    adminListUsers({ page, limit, ...(status && { status }), ...(role && { role }), ...(search && { q: search }) })
      .then((d) => {
        if (cancelled) return;
        setResult({ key: queryKey, data: d });
        setError("");
      })
      .catch((err) => !cancelled && setError(parseApiError(err).message));
    return () => {
      cancelled = true;
    };
  }, [queryKey, page, limit, status, role, search]);

  const data = result?.data;
  // Đang tải bộ lọc mới: giữ bảng cũ (làm mờ) thay vì nháy "Đang tải..."
  const loading = !error && result?.key !== queryKey;

  const runSearch = (value, opts) => {
    clearTimeout(timer.current);
    if (value.trim() !== search) update({ q: value.trim() }, opts);
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-1 border-b border-zinc-200" role="tablist" aria-label="Lọc theo trạng thái">
        {TABS.map((t) => (
          <button
            key={t.count}
            type="button"
            role="tab"
            aria-selected={status === t.key}
            onClick={() => t.key !== status && update({ status: t.key })}
            className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${
              status === t.key ? "border-rose-600 text-rose-700" : "border-transparent text-zinc-500 hover:text-zinc-800"
            }`}
          >
            {t.label}
            {data && <span className="ml-1.5 rounded-full bg-zinc-100 px-1.5 text-xs text-zinc-600">{data.counts[t.count]}</span>}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        <form
          role="search"
          className="flex flex-1 gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            runSearch(q);
          }}
        >
          <label htmlFor="user-search" className="sr-only">
            Tìm người dùng
          </label>
          <input
            id="user-search"
            value={q}
            onChange={(e) => {
              const value = e.target.value;
              setQ(value);
              clearTimeout(timer.current);
              timer.current = setTimeout(() => runSearch(value, { replace: true }), SEARCH_DELAY);
            }}
            type="search"
            placeholder="Tên (không cần dấu), đầu email hoặc số điện thoại"
            className="w-full max-w-md rounded-lg border border-zinc-300 px-3 py-2 text-sm"
          />
          <button type="submit" className="rounded-lg border border-zinc-300 px-4 py-2 text-sm hover:bg-zinc-50">
            Tìm
          </button>
        </form>
        <label className="flex items-center gap-2 text-sm text-zinc-600">
          Vai trò
          <select
            value={role}
            onChange={(e) => update({ role: e.target.value })}
            className="rounded-lg border border-zinc-300 bg-white px-2 py-2 text-sm"
          >
            <option value="">Tất cả</option>
            <option value="user">Khách hàng</option>
            <option value="admin">Quản trị viên</option>
          </select>
        </label>
      </div>

      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      <div ref={tableRef} className={`overflow-x-auto rounded-xl border border-zinc-200 bg-white transition-opacity ${loading && data ? "opacity-50" : ""}`} aria-busy={loading}>
        <table className="w-full min-w-[760px] text-sm">
          <thead className="bg-zinc-50 text-left text-xs font-medium uppercase tracking-wide text-zinc-500">
            <tr>
              <th className="px-4 py-3">Người dùng</th>
              <th className="px-4 py-3">Vai trò</th>
              <th className="px-4 py-3 text-right">Số đơn</th>
              <th className="px-4 py-3 text-right">Đã chi</th>
              <th className="px-4 py-3">Tham gia</th>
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
                  Không có người dùng nào
                </td>
              </tr>
            )}
            {data?.items.map((u) => (
              <tr key={u._id} className="border-t border-zinc-100 hover:bg-zinc-50" data-testid="admin-user-row">
                <td className="px-4 py-3">
                  <Link href={`/admin/users/${u._id}`} className="font-medium text-rose-700 hover:underline">
                    {u.name}
                  </Link>
                  <p className="text-xs text-zinc-500">
                    {u.email}
                    {u.phone ? ` · ${u.phone}` : ""}
                  </p>
                </td>
                <td className="px-4 py-3 text-zinc-600">{u.role === "admin" ? "Quản trị viên" : "Khách hàng"}</td>
                <td className="px-4 py-3 text-right tabular-nums">{u.orderCount}</td>
                <td className="px-4 py-3 text-right tabular-nums">{formatPrice(u.totalSpent)}</td>
                <td className="px-4 py-3 text-zinc-600">{new Date(u.createdAt).toLocaleDateString("vi-VN")}</td>
                <td className="px-4 py-3">
                  <UserStatusBadge locked={u.isLocked} />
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
          label="người dùng"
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

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { adminListUsers } from "@/services/adminOrder.service";
import { parseApiError } from "@/lib/api";
import { formatPrice } from "@/lib/format";

const PAGE_SIZE = 20;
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

// Danh sách người dùng: tab trạng thái (kèm số lượng), lọc vai trò, tìm tên / email / SĐT, phân trang
export default function AdminUserTable() {
  const [status, setStatus] = useState("");
  const [role, setRole] = useState("");
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    adminListUsers({ page, limit: PAGE_SIZE, ...(status && { status }), ...(role && { role }), ...(search && { q: search }) })
      .then((d) => {
        if (cancelled) return;
        setData(d);
        setError("");
      })
      .catch((err) => !cancelled && setError(parseApiError(err).message));
    return () => {
      cancelled = true;
    };
  }, [status, role, search, page]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-1 border-b border-zinc-200" role="tablist" aria-label="Lọc theo trạng thái">
        {TABS.map((t) => (
          <button
            key={t.count}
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
            setSearch(q.trim());
            setPage(1);
          }}
        >
          <label htmlFor="user-search" className="sr-only">
            Tìm người dùng
          </label>
          <input
            id="user-search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Tên, email hoặc số điện thoại"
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
            onChange={(e) => {
              setRole(e.target.value);
              setPage(1);
            }}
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

      <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white">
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

      {data?.totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 text-sm">
          <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded-lg border border-zinc-300 px-3 py-1.5 disabled:opacity-40">
            ← Trước
          </button>
          <span>
            Trang {page} / {data.totalPages}
          </span>
          <button type="button" disabled={page >= data.totalPages} onClick={() => setPage((p) => p + 1)} className="rounded-lg border border-zinc-300 px-3 py-1.5 disabled:opacity-40">
            Sau →
          </button>
        </div>
      )}
    </div>
  );
}

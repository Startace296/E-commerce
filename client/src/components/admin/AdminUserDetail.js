"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import OrderStatusBadge from "@/components/orders/OrderStatusBadge";
import { UserStatusBadge } from "./AdminUserTable";
import { adminGetUser, adminSetUserLocked } from "@/services/adminOrder.service";
import { useAuthStore } from "@/store/authStore";
import { parseApiError } from "@/lib/api";
import { formatPrice } from "@/lib/format";
import { formatAddress, formatDateTime } from "@/lib/orders";

// Chi tiết người dùng: thông tin, thống kê mua hàng, đơn gần đây, sổ địa chỉ; khóa / mở khóa.
export default function AdminUserDetail() {
  const { id } = useParams();
  const currentAdminId = useAuthStore((s) => s.user?._id);
  const [user, setUser] = useState(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let cancelled = false;
    adminGetUser(id)
      .then((u) => !cancelled && setUser(u))
      .catch((err) => !cancelled && setError(parseApiError(err).message));
    return () => {
      cancelled = true;
    };
  }, [id]);

  const toggleLock = async () => {
    const locking = !user.isLocked;
    const question = locking
      ? `Khóa tài khoản ${user.email}? Người này bị đăng xuất khỏi mọi thiết bị ngay và không đăng nhập lại được.`
      : `Mở khóa tài khoản ${user.email}?`;
    if (!window.confirm(question)) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const updated = await adminSetUserLocked(user._id, { locked: locking, reason: reason.trim() });
      setUser(updated);
      setReason("");
      setNotice(locking ? "Đã khóa tài khoản" : "Đã mở khóa tài khoản");
    } catch (err) {
      setError(parseApiError(err).message);
    } finally {
      setBusy(false);
    }
  };

  if (!user) {
    return error ? (
      <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
        {error}
      </p>
    ) : (
      <div className="h-80 animate-pulse rounded-xl bg-zinc-100" aria-busy="true" />
    );
  }

  const isSelf = user._id === currentAdminId;
  const canLock = !isSelf && (user.isLocked || user.role !== "admin");

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/admin/users" className="text-sm text-zinc-500 hover:text-rose-600">
            ← Danh sách người dùng
          </Link>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">{user.name}</h1>
          <p className="text-sm text-zinc-500">
            {user.email}
            {user.phone ? ` · ${user.phone}` : ""} · {user.role === "admin" ? "Quản trị viên" : "Khách hàng"} · tham gia{" "}
            {new Date(user.createdAt).toLocaleDateString("vi-VN")}
          </p>
        </div>
        <UserStatusBadge locked={user.isLocked} />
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

      <dl className="grid gap-3 sm:grid-cols-3">
        {[
          ["Số đơn", user.orderCount, "user-order-count"],
          ["Đã chi (đơn đã giao)", formatPrice(user.totalSpent), "user-total-spent"],
          ["Đặt gần nhất", user.lastOrderAt ? formatDateTime(user.lastOrderAt) : "—", "user-last-order"],
        ].map(([label, value, testId]) => (
          <div key={label} className="rounded-xl border border-zinc-200 bg-white p-4">
            <dt className="text-sm text-zinc-500">{label}</dt>
            <dd className="mt-1 text-xl font-semibold" data-testid={testId}>
              {value}
            </dd>
          </div>
        ))}
      </dl>

      <section className={`rounded-xl border p-5 ${user.isLocked ? "border-red-200 bg-red-50/50" : "border-zinc-200 bg-white"}`} aria-label="Khóa tài khoản">
        {user.isLocked ? (
          <p className="text-sm text-red-800">
            Tài khoản bị khóa lúc {formatDateTime(user.lockedAt)}
            {user.lockReason ? ` · Lý do: ${user.lockReason}` : ""}
          </p>
        ) : (
          <p className="text-sm text-zinc-600">Khóa tài khoản: đăng xuất khỏi mọi thiết bị ngay, không đăng nhập lại được cho tới khi mở khóa.</p>
        )}
        {canLock ? (
          <div className="mt-3 flex flex-wrap items-end gap-2">
            {!user.isLocked && (
              <label className="flex min-w-60 flex-1 flex-col gap-1 text-sm">
                Lý do (người dùng thấy khi đăng nhập)
                <input value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} className="rounded-lg border border-zinc-300 bg-white px-3 py-2" />
              </label>
            )}
            <button
              type="button"
              onClick={toggleLock}
              disabled={busy}
              className={`rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50 ${
                user.isLocked ? "bg-zinc-900 text-white hover:bg-zinc-700" : "border border-red-300 bg-white text-red-700 hover:bg-red-50"
              }`}
            >
              {user.isLocked ? "Mở khóa tài khoản" : "Khóa tài khoản"}
            </button>
          </div>
        ) : (
          <p className="mt-2 text-xs text-zinc-500">
            {isSelf ? "Không thể tự khóa tài khoản của chính mình." : "Không thể khóa tài khoản quản trị viên."}
          </p>
        )}
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-xl border border-zinc-200 bg-white p-5">
          <h2 className="font-semibold">Đơn hàng gần đây</h2>
          {user.recentOrders.length === 0 ? (
            <p className="mt-2 text-sm text-zinc-500">Chưa có đơn hàng.</p>
          ) : (
            <ul className="mt-3 divide-y divide-zinc-100 text-sm">
              {user.recentOrders.map((o) => (
                <li key={o._id} className="flex items-center justify-between gap-3 py-2">
                  <Link href={`/admin/orders/${o.orderNumber}`} className="font-mono font-medium text-rose-700 hover:underline">
                    {o.orderNumber}
                  </Link>
                  <span className="text-zinc-500">{formatDateTime(o.createdAt)}</span>
                  <span className="tabular-nums">{formatPrice(o.total)}</span>
                  <OrderStatusBadge status={o.status} />
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="rounded-xl border border-zinc-200 bg-white p-5">
          <h2 className="font-semibold">Sổ địa chỉ</h2>
          {user.addresses.length === 0 ? (
            <p className="mt-2 text-sm text-zinc-500">Chưa có địa chỉ.</p>
          ) : (
            <ul className="mt-3 flex flex-col gap-2 text-sm">
              {user.addresses.map((a) => (
                <li key={a._id}>
                  <span className="font-medium">
                    {a.fullName} · {a.phone}
                  </span>
                  {a.isDefault && <span className="ml-2 rounded bg-zinc-100 px-1.5 text-xs text-zinc-600">Mặc định</span>}
                  <span className="block text-zinc-600">{formatAddress(a)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/store/authStore";
import { logoutAll } from "@/services/auth.service";
import { parseApiError } from "@/lib/api";
import ChangePasswordForm from "./ChangePasswordForm";

export default function ProfileInfo() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const clearUser = useAuthStore((s) => s.clearUser);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  if (!user) return null;

  const onLogoutAll = async () => {
    if (!window.confirm("Đăng xuất khỏi tất cả thiết bị, kể cả thiết bị này?")) return;
    setPending(true);
    setError("");
    try {
      await logoutAll();
      clearUser();
      router.push("/login");
    } catch (err) {
      setError(parseApiError(err).message);
      setPending(false);
    }
  };

  const rows = [
    ["Họ tên", user.name],
    ["Email", user.email],
    ["Vai trò", user.role === "admin" ? "Quản trị viên" : "Khách hàng"],
    ["Ngày tham gia", user.createdAt ? new Date(user.createdAt).toLocaleDateString("vi-VN") : "—"],
  ];

  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-10">
      <h1 className="text-2xl font-semibold tracking-tight">Tài khoản của tôi</h1>
      <dl className="mt-6 divide-y divide-zinc-200 rounded-xl border border-zinc-200 bg-white">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4 px-5 py-3 text-sm">
            <dt className="text-zinc-500">{label}</dt>
            <dd className="font-medium text-zinc-900">{value}</dd>
          </div>
        ))}
      </dl>

      <section className="mt-8 rounded-xl border border-zinc-200 bg-white p-5">
        <h2 className="text-sm font-semibold text-zinc-900">Đổi mật khẩu</h2>
        <p className="mt-1 text-sm text-zinc-600">
          Sau khi đổi, mọi thiết bị khác sẽ bị đăng xuất. Thiết bị này vẫn giữ đăng nhập.
        </p>
        <ChangePasswordForm />
      </section>

      <section className="mt-6 rounded-xl border border-zinc-200 bg-white p-5">
        <h2 className="text-sm font-semibold text-zinc-900">Bảo mật</h2>
        <p className="mt-1 text-sm text-zinc-600">
          Nghi ngờ tài khoản bị dùng ở nơi khác? Đăng xuất khỏi mọi thiết bị đang đăng nhập.
        </p>
        {error && (
          <p role="alert" className="mt-3 text-sm text-red-600">
            {error}
          </p>
        )}
        <button
          type="button"
          onClick={onLogoutAll}
          disabled={pending}
          className="mt-4 rounded-lg border border-red-300 px-3 py-1.5 text-sm font-medium text-red-700 transition hover:bg-red-50 disabled:opacity-60"
        >
          {pending ? "Đang đăng xuất..." : "Đăng xuất khỏi tất cả thiết bị"}
        </button>
      </section>
    </main>
  );
}

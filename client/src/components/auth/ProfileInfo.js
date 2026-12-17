"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/store/authStore";
import { logoutAll } from "@/services/auth.service";
import { parseApiError } from "@/lib/api";
import ChangePasswordForm from "./ChangePasswordForm";
import VerifyEmailNotice from "./VerifyEmailNotice";
import ProfileForm from "@/components/account/ProfileForm";
import AddressBook from "@/components/account/AddressBook";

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

  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Tài khoản của tôi</h1>
          <p className="mt-1 text-sm text-zinc-500">
            {user.role === "admin" ? "Quản trị viên" : "Khách hàng"}
            {user.createdAt && ` · Tham gia ${new Date(user.createdAt).toLocaleDateString("vi-VN")}`}
          </p>
        </div>
        <Link href="/orders" className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium hover:border-rose-300 hover:text-rose-700">
          Đơn hàng của tôi →
        </Link>
      </div>

      <VerifyEmailNotice className="mt-6" />

      <section className="mt-6 rounded-xl border border-zinc-200 bg-white p-5" aria-labelledby="profile-heading">
        <h2 id="profile-heading" className="text-sm font-semibold text-zinc-900">
          Thông tin cá nhân
        </h2>
        {/* key: user đổi (vd. đăng nhập tài khoản khác) thì form điền lại */}
        <ProfileForm key={user._id} user={user} />
      </section>

      <section className="mt-6 rounded-xl border border-zinc-200 bg-white p-5" aria-labelledby="address-heading">
        <h2 id="address-heading" className="text-sm font-semibold text-zinc-900">
          Sổ địa chỉ
        </h2>
        <p className="mt-1 text-sm text-zinc-600">Địa chỉ mặc định được chọn sẵn khi đặt hàng.</p>
        <AddressBook />
      </section>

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

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAuthStore } from "@/store/authStore";
import { logout } from "@/services/auth.service";

export default function Header() {
  const router = useRouter();
  const status = useAuthStore((s) => s.status);
  const user = useAuthStore((s) => s.user);
  const clearUser = useAuthStore((s) => s.clearUser);
  const [loggingOut, setLoggingOut] = useState(false);

  const onLogout = async () => {
    setLoggingOut(true);
    try {
      // Chỉ server mới xóa được cookie httpOnly
      await logout();
    } catch {
      // Lỗi mạng: vẫn đăng xuất trên giao diện
    } finally {
      clearUser();
      setLoggingOut(false);
      router.push("/login");
    }
  };

  return (
    <header className="border-b border-zinc-200 bg-white">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
        <Link href="/" className="text-lg font-bold tracking-tight text-rose-600">
          Cosmetics Shop
        </Link>

        <nav className="flex items-center gap-3 text-sm">
          {status === "loading" ? (
            // Giữ chỗ để header không "nhảy" trong lúc chờ /auth/me
            <span aria-hidden className="h-8 w-40 animate-pulse rounded bg-zinc-100" />
          ) : status === "authenticated" && user ? (
            <>
              {user.role === "admin" && (
                <Link
                  href="/admin"
                  className="rounded bg-zinc-900 px-2 py-0.5 text-xs font-medium text-white hover:bg-zinc-700"
                >
                  Quản trị
                </Link>
              )}
              <Link href="/profile" className="font-medium text-zinc-800 hover:text-rose-600">
                Xin chào, {user.name}
              </Link>
              <button
                type="button"
                onClick={onLogout}
                disabled={loggingOut}
                className="rounded-lg border border-zinc-300 px-3 py-1.5 text-zinc-700 transition hover:bg-zinc-50 disabled:opacity-60"
              >
                {loggingOut ? "Đang đăng xuất..." : "Đăng xuất"}
              </button>
            </>
          ) : (
            <>
              <Link href="/login" className="px-2 py-1.5 text-zinc-700 hover:text-rose-600">
                Đăng nhập
              </Link>
              <Link
                href="/register"
                className="rounded-lg bg-rose-600 px-3 py-1.5 font-medium text-white transition hover:bg-rose-700"
              >
                Đăng ký
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}

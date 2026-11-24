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
                // Nút rõ ràng (không phải nhãn nhỏ) để admin thấy ngay lối vào trang quản trị
                <Link
                  href="/admin"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 font-medium text-rose-700 transition hover:border-rose-300 hover:bg-rose-100"
                >
                  <svg aria-hidden viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4">
                    <path d="M3 3h6v6H3V3Zm8 0h6v6h-6V3ZM3 11h6v6H3v-6Zm8 0h6v6h-6v-6Z" />
                  </svg>
                  Trang quản trị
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

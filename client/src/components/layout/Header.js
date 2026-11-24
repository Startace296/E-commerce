"use client";

import Link from "next/link";
import Form from "next/form";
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
      {/* Mobile: ô tìm kiếm xuống hàng thứ 2 (order-last + w-full); từ sm trở lên nằm cùng hàng */}
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:h-16 sm:flex-nowrap sm:py-0">
        <Link href="/" className="shrink-0 text-lg font-bold tracking-tight text-rose-600">
          Cosmetics Shop
        </Link>
        <Link href="/products" className="hidden text-sm font-medium text-zinc-700 hover:text-rose-600 sm:block">
          Sản phẩm
        </Link>

        {/* Tìm kiếm: form GET tới /products?q=... (chạy cả khi JS chưa tải) */}
        <Form action="/products" role="search" className="order-last w-full sm:order-none sm:ml-auto sm:w-auto sm:max-w-xs sm:flex-1">
          <label htmlFor="site-search" className="sr-only">
            Tìm sản phẩm
          </label>
          <input
            id="site-search"
            name="q"
            type="search"
            placeholder="Tìm sản phẩm..."
            maxLength={100}
            className="w-full rounded-full border border-zinc-300 bg-zinc-50 px-4 py-1.5 text-sm outline-none transition focus:border-rose-400 focus:bg-white"
          />
        </Form>

        <nav className="ml-auto flex shrink-0 items-center gap-3 text-sm sm:ml-0">
          {status === "loading" ? (
            // Giữ chỗ để header không "nhảy" trong lúc chờ /auth/me
            <span aria-hidden className="h-8 w-40 animate-pulse rounded bg-zinc-100" />
          ) : status === "authenticated" && user ? (
            <>
              {user.role === "admin" && (
                // Nút rõ ràng (không phải nhãn nhỏ) để admin thấy ngay lối vào trang quản trị
                <Link
                  href="/admin"
                  aria-label="Trang quản trị"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 font-medium text-rose-700 transition hover:border-rose-300 hover:bg-rose-100"
                >
                  <svg aria-hidden viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4">
                    <path d="M3 3h6v6H3V3Zm8 0h6v6h-6V3ZM3 11h6v6H3v-6Zm8 0h6v6h-6v-6Z" />
                  </svg>
                  <span className="hidden md:inline">Trang quản trị</span>
                  <span className="md:hidden">Quản trị</span>
                </Link>
              )}
              <Link
                href="/profile"
                aria-label={`Tài khoản: ${user.name}`}
                className="max-w-28 truncate font-medium text-zinc-800 hover:text-rose-600 md:max-w-48"
              >
                <span className="hidden md:inline">Xin chào, </span>
                {user.name}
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

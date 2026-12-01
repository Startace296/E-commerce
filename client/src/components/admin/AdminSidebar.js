"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export const ADMIN_LINKS = [
  { href: "/admin", label: "Tổng quan", exact: true },
  { href: "/admin/orders", label: "Đơn hàng" },
  { href: "/admin/users", label: "Người dùng" },
  { href: "/admin/coupons", label: "Mã giảm giá" },
  { href: "/admin/reviews", label: "Đánh giá" },
  { href: "/admin/products", label: "Sản phẩm" },
  { href: "/admin/categories", label: "Danh mục" },
  { href: "/admin/brands", label: "Thương hiệu" },
];

export function isActiveLink(pathname, { href, exact }) {
  return exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
}

export default function AdminSidebar() {
  const pathname = usePathname();
  return (
    <aside className="border-b border-zinc-200 bg-white md:w-56 md:shrink-0 md:border-b-0 md:border-r">
      <p className="hidden px-5 pt-6 text-xs font-semibold uppercase tracking-wider text-zinc-400 md:block">Quản trị</p>
      <nav aria-label="Menu quản trị" className="flex gap-1 overflow-x-auto p-2 md:flex-col md:p-3">
        {ADMIN_LINKS.map((link) => {
          const active = isActiveLink(pathname, link);
          return (
            <Link
              key={link.href}
              href={link.href}
              aria-current={active ? "page" : undefined}
              className={`whitespace-nowrap rounded-lg px-3 py-2 text-sm transition ${
                active ? "bg-rose-50 font-semibold text-rose-700" : "text-zinc-700 hover:bg-zinc-100"
              }`}
            >
              {link.label}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}

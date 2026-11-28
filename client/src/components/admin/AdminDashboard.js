"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { adminListBrands, adminListCategories, adminListProducts } from "@/services/catalog.service";
import { adminListOrders } from "@/services/adminOrder.service";
import { parseApiError } from "@/lib/api";
import OrphanImagesCard from "./OrphanImagesCard";

export default function AdminDashboard() {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      adminListProducts({ limit: 1 }),
      adminListProducts({ limit: 1, status: "inactive" }),
      adminListCategories(),
      adminListBrands(),
      adminListOrders({ limit: 1 }),
    ])
      .then(([all, hidden, categories, brands, orders]) => {
        if (!cancelled) {
          setStats({
            products: all.total,
            hidden: hidden.total,
            categories: categories.length,
            brands: brands.length,
            pendingOrders: orders.counts.pending,
            orders: orders.total,
          });
        }
      })
      .catch((err) => !cancelled && setError(parseApiError(err).message));
    return () => {
      cancelled = true;
    };
  }, []);

  const cards = [
    {
      key: "pending-orders",
      label: "Đơn chờ xác nhận",
      value: stats?.pendingOrders,
      sub: stats && `${stats.orders} đơn tất cả`,
      href: "/admin/orders?status=pending",
      highlight: stats?.pendingOrders > 0,
    },
    { key: "products", label: "Sản phẩm", value: stats?.products, sub: stats && `${stats.hidden} đang ẩn`, href: "/admin/products" },
    { key: "categories", label: "Danh mục", value: stats?.categories, href: "/admin/categories" },
    { key: "brands", label: "Thương hiệu", value: stats?.brands, href: "/admin/brands" },
  ];

  return (
    <>
      {error && (
        <p role="alert" className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((c) => (
          <Link
            key={c.key}
            href={c.href}
            className={`rounded-xl border bg-white p-5 transition hover:border-rose-300 ${c.highlight ? "border-amber-300 bg-amber-50/50" : "border-zinc-200"}`}
          >
            <p className="text-sm text-zinc-500">{c.label}</p>
            <p className="mt-1 text-3xl font-semibold tabular-nums" data-testid={`stat-${c.key}`}>
              {c.value ?? "…"}
            </p>
            {c.sub && <p className="mt-1 text-xs text-zinc-500">{c.sub}</p>}
          </Link>
        ))}
      </div>
      <Link href="/admin/products/new" className="mt-6 inline-block rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700">
        + Thêm sản phẩm
      </Link>
      <OrphanImagesCard />
    </>
  );
}

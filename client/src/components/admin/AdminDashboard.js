"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { adminListBrands, adminListCategories, adminListProducts } from "@/services/catalog.service";
import { adminGetStats, adminListOrders } from "@/services/adminOrder.service";
import { parseApiError } from "@/lib/api";
import { formatCompactVnd, formatPrice } from "@/lib/format";
import { productUrl } from "@/lib/catalog";
import { ORDER_STATUS } from "@/lib/orders";
import OrderStatusBadge from "@/components/orders/OrderStatusBadge";
import RevenueChart from "./RevenueChart";
import OrphanImagesCard from "./OrphanImagesCard";

export const PERIODS = [3, 6, 12, 24];

// Thẻ số: nhãn · giá trị (số lớn dùng chữ số tỷ lệ, không tabular) · dòng phụ
function StatTile({ label, value, sub, testId, hero = false, className = "" }) {
  return (
    <div className={`rounded-xl border border-zinc-200 bg-white p-5 ${className}`}>
      <p className="text-sm text-zinc-500">{label}</p>
      <p className={`mt-1 font-semibold tracking-tight text-zinc-900 ${hero ? "text-4xl sm:text-5xl" : "text-2xl"}`} data-testid={testId}>
        {value ?? "…"}
      </p>
      {sub && <p className="mt-1 text-xs text-zinc-500">{sub}</p>}
    </div>
  );
}

// Top sản phẩm: danh sách xếp hạng, mỗi dòng một thanh cùng tông (track nhạt hơn của cùng màu)
function TopProducts({ items }) {
  const max = Math.max(1, ...items.map((p) => p.quantity));
  return (
    <section className="rounded-xl border border-zinc-200 bg-white p-5" aria-labelledby="top-products-title">
      <h2 id="top-products-title" className="font-semibold">
        Top sản phẩm bán chạy
      </h2>
      <p className="text-xs text-zinc-500">Theo số lượng, không tính đơn đã hủy</p>
      {items.length === 0 ? (
        <p className="mt-6 text-sm text-zinc-500">Chưa có đơn hàng trong khoảng thời gian này.</p>
      ) : (
        <ol className="mt-4 flex flex-col gap-3">
          {items.map((p, i) => (
            <li key={p.productId} data-testid="top-product">
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0 truncate">
                  <span className="mr-1.5 text-zinc-400">{i + 1}.</span>
                  <Link href={productUrl(p.slug)} className="font-medium hover:text-rose-700">
                    {p.name}
                  </Link>
                </span>
                <span className="shrink-0 tabular-nums text-zinc-600">
                  <span className="font-semibold text-zinc-900">{p.quantity}</span> sp · {formatCompactVnd(p.revenue)}
                </span>
              </div>
              <div className="mt-1.5 h-2 rounded-full bg-rose-100" aria-hidden>
                <div className="h-2 rounded-full bg-rose-600" style={{ width: `${(p.quantity / max) * 100}%` }} />
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

// Mã giảm giá trong khoảng thời gian: tóm tắt + bảng xếp hạng theo số lần dùng (thanh cùng tông theo tỉ lệ)
function CouponStats({ data }) {
  const share = data.eligibleOrders ? Math.round((data.orders / data.eligibleOrders) * 100) : 0;
  const max = Math.max(1, ...data.top.map((c) => c.uses));
  return (
    <section className="rounded-xl border border-zinc-200 bg-white p-5" aria-labelledby="coupon-stats-title">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="coupon-stats-title" className="font-semibold">
          Mã giảm giá
        </h2>
        <Link href="/admin/coupons" className="text-sm text-rose-600 hover:underline">
          Quản lý mã →
        </Link>
      </div>
      <p className="text-xs text-zinc-500">Đơn không hủy, theo ngày đặt</p>
      {data.orders === 0 ? (
        <p className="mt-6 text-sm text-zinc-500">Chưa có đơn nào dùng mã giảm giá trong khoảng thời gian này.</p>
      ) : (
        <>
          <dl className="mt-4 grid gap-4 sm:grid-cols-3">
            <div>
              <dt className="text-sm text-zinc-500">Đơn dùng mã</dt>
              <dd className="text-2xl font-semibold" data-testid="coupon-orders">
                {data.orders}
              </dd>
              <dd className="text-xs text-zinc-500">{share}% số đơn</dd>
            </div>
            <div>
              <dt className="text-sm text-zinc-500">Tổng tiền đã giảm</dt>
              <dd className="text-2xl font-semibold" data-testid="coupon-discount">
                {formatPrice(data.discount)}
              </dd>
            </div>
            <div>
              <dt className="text-sm text-zinc-500">Doanh số các đơn dùng mã</dt>
              <dd className="text-2xl font-semibold" data-testid="coupon-sales">
                {formatCompactVnd(data.sales)}
              </dd>
              <dd className="text-xs text-zinc-500">Khách đã trả, sau giảm giá</dd>
            </div>
          </dl>
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[520px] text-sm">
              <caption className="sr-only">Mã giảm giá dùng nhiều nhất</caption>
              <thead className="text-left text-xs text-zinc-500">
                <tr>
                  <th className="py-1.5 font-medium">Mã</th>
                  <th className="py-1.5 font-medium">Lượt dùng</th>
                  <th className="py-1.5 text-right font-medium">Đã giảm</th>
                  <th className="py-1.5 text-right font-medium">Doanh số</th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {data.top.map((c) => (
                  <tr key={c.code} className="border-t border-zinc-100" data-testid="coupon-stat-row">
                    <td className="py-2 font-mono font-semibold">{c.code}</td>
                    <td className="py-2">
                      <div className="flex items-center gap-2">
                        <span className="w-8">{c.uses}</span>
                        <span className="h-2 w-32 rounded-full bg-rose-100" aria-hidden>
                          <span className="block h-2 rounded-full bg-rose-600" style={{ width: `${(c.uses / max) * 100}%` }} />
                        </span>
                      </div>
                    </td>
                    <td className="py-2 text-right">{formatPrice(c.discount)}</td>
                    <td className="py-2 text-right">{formatCompactVnd(c.sales)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

function OrdersByStatus({ counts }) {
  return (
    <section className="rounded-xl border border-zinc-200 bg-white p-5" aria-labelledby="orders-status-title">
      <h2 id="orders-status-title" className="font-semibold">
        Đơn hàng theo trạng thái
      </h2>
      <p className="text-xs text-zinc-500">Theo ngày đặt</p>
      <ul className="mt-4 flex flex-col divide-y divide-zinc-100">
        {Object.keys(ORDER_STATUS).map((s) => (
          <li key={s}>
            <Link href={`/admin/orders?status=${s}`} className="flex items-center justify-between py-2 text-sm hover:bg-zinc-50">
              <OrderStatusBadge status={s} />
              <span className="font-semibold tabular-nums" data-testid={`status-count-${s}`}>
                {counts[s] ?? 0}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function AdminDashboard() {
  const [months, setMonths] = useState(12);
  const [stats, setStats] = useState(null);
  const [loadingStats, setLoadingStats] = useState(true);
  const [store, setStore] = useState(null);
  const [error, setError] = useState("");

  // Số liệu cửa hàng (sản phẩm, danh mục, đơn chờ): không phụ thuộc khoảng thời gian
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
          setStore({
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

  // Doanh thu, biểu đồ, top sản phẩm theo khoảng thời gian. Đổi khoảng: giữ số cũ (mờ) tới khi có số mới.
  useEffect(() => {
    let cancelled = false;
    adminGetStats(months)
      .then((s) => {
        if (cancelled) return;
        setStats(s);
        setLoadingStats(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(parseApiError(err).message);
        setLoadingStats(false);
      });
    return () => {
      cancelled = true;
    };
  }, [months]);

  const t = stats?.totals;
  const storeCards = [
    {
      key: "pending-orders",
      label: "Đơn chờ xác nhận",
      value: store?.pendingOrders,
      sub: store && `${store.orders} đơn tất cả`,
      href: "/admin/orders?status=pending",
      highlight: store?.pendingOrders > 0,
    },
    { key: "products", label: "Sản phẩm", value: store?.products, sub: store && `${store.hidden} đang ẩn`, href: "/admin/products" },
    { key: "categories", label: "Danh mục", value: store?.categories, href: "/admin/categories" },
    { key: "brands", label: "Thương hiệu", value: store?.brands, href: "/admin/brands" },
  ];

  return (
    <div className="flex flex-col gap-6">
      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      {/* Bộ lọc thời gian: một hàng phía trên, áp dụng cho mọi số liệu bán hàng bên dưới */}
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Khoảng thời gian">
        <span className="text-sm text-zinc-600">Khoảng thời gian:</span>
        {PERIODS.map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={months === m}
            onClick={() => {
              if (m === months) return;
              setLoadingStats(true);
              setMonths(m);
            }}
            className={`rounded-lg border px-3 py-1.5 text-sm ${
              months === m ? "border-rose-600 bg-rose-50 font-semibold text-rose-700" : "border-zinc-300 hover:bg-zinc-50"
            }`}
          >
            {m} tháng
          </button>
        ))}
      </div>

      <div className={`flex flex-col gap-6 transition-opacity ${loadingStats && stats ? "opacity-50" : ""}`} aria-busy={loadingStats}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <StatTile
            hero
            className="sm:col-span-2"
            label={`Doanh thu ${months} tháng`}
            value={t && formatPrice(t.revenue)}
            sub={t && `${t.deliveredOrders} đơn đã giao`}
            testId="stat-revenue"
          />
          <StatTile label="Số đơn" value={t?.orders} sub="Đặt trong khoảng thời gian" testId="stat-orders" />
          <StatTile label="Số khách" value={t?.buyers} sub={t && `khách đã mua · ${t.customers} tài khoản`} testId="stat-customers" />
          <StatTile label="Giá trị TB / đơn" value={t && formatCompactVnd(t.avgOrderValue)} sub="Đơn đã giao" testId="stat-aov" />
        </div>

        {stats && <RevenueChart data={stats.revenueByMonth} />}

        {stats && (
          <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
            <TopProducts items={stats.topProducts} />
            <OrdersByStatus counts={stats.ordersByStatus} />
          </div>
        )}

        {stats?.coupons && <CouponStats data={stats.coupons} />}
      </div>

      <section aria-labelledby="store-title">
        <h2 id="store-title" className="mb-3 font-semibold">
          Cửa hàng
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {storeCards.map((c) => (
            <Link
              key={c.key}
              href={c.href}
              className={`rounded-xl border bg-white p-5 transition hover:border-rose-300 ${c.highlight ? "border-amber-300 bg-amber-50/50" : "border-zinc-200"}`}
            >
              <p className="text-sm text-zinc-500">{c.label}</p>
              <p className="mt-1 text-3xl font-semibold" data-testid={`stat-${c.key}`}>
                {c.value ?? "…"}
              </p>
              {c.sub && <p className="mt-1 text-xs text-zinc-500">{c.sub}</p>}
            </Link>
          ))}
        </div>
        <Link href="/admin/products/new" className="mt-4 inline-block rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700">
          + Thêm sản phẩm
        </Link>
      </section>

      <OrphanImagesCard />
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { adminListProducts, deleteProduct, setProductStatus } from "@/services/catalog.service";
import { parseApiError } from "@/lib/api";
import { formatPriceRange } from "@/lib/format";

const LIMIT = 20;
const STATUS_OPTIONS = [
  ["all", "Tất cả"],
  ["active", "Đang bán"],
  ["inactive", "Đang ẩn"],
];

export default function ProductTable() {
  const [query, setQuery] = useState({ q: "", status: "all", page: 1 });
  const [search, setSearch] = useState("");
  const [data, setData] = useState(null); // { items, total, totalPages, page }
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  // cancelled: đổi bộ lọc nhanh -> bỏ kết quả của request cũ về muộn
  useEffect(() => {
    let cancelled = false;
    adminListProducts({ ...query, limit: LIMIT })
      .then((res) => {
        if (cancelled) return;
        setData(res);
        setError("");
      })
      .catch((err) => !cancelled && setError(parseApiError(err).message));
    return () => {
      cancelled = true;
    };
  }, [query, reloadKey]);

  const reload = () => setReloadKey((k) => k + 1);

  const onSearch = (e) => {
    e.preventDefault();
    setQuery((q) => ({ ...q, q: search.trim(), page: 1 }));
  };

  const toggle = async (p) => {
    setBusyId(p._id);
    try {
      const updated = await setProductStatus(p._id, !p.isActive);
      setData((d) => ({ ...d, items: d.items.map((x) => (x._id === p._id ? { ...x, isActive: updated.isActive } : x)) }));
    } catch (err) {
      setError(parseApiError(err).message);
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (p) => {
    if (!window.confirm(`Xóa vĩnh viễn "${p.name}"? Ảnh của sản phẩm cũng bị xóa.`)) return;
    setBusyId(p._id);
    try {
      await deleteProduct(p._id);
      reload();
    } catch (err) {
      setError(parseApiError(err).message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <form onSubmit={onSearch} className="flex gap-2" role="search">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm theo tên (không cần dấu)"
            aria-label="Tìm sản phẩm"
            className="w-64 rounded-lg border border-zinc-300 px-3 py-1.5 text-sm outline-none focus:ring-2 focus:ring-rose-100"
          />
          <button type="submit" className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm hover:bg-zinc-50">
            Tìm
          </button>
        </form>
        <div className="flex items-center gap-2">
          <select
            aria-label="Lọc trạng thái"
            value={query.status}
            onChange={(e) => setQuery((q) => ({ ...q, status: e.target.value, page: 1 }))}
            className="rounded-lg border border-zinc-300 px-2 py-1.5 text-sm"
          >
            {STATUS_OPTIONS.map(([v, label]) => (
              <option key={v} value={v}>
                {label}
              </option>
            ))}
          </select>
          <Link href="/admin/products/new" className="rounded-lg bg-rose-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-rose-700">
            + Thêm sản phẩm
          </Link>
        </div>
      </div>

      {error && (
        <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="mt-4 overflow-x-auto rounded-xl border border-zinc-200 bg-white">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="bg-zinc-50 text-left text-xs text-zinc-500">
            <tr>
              <th className="px-3 py-2 font-medium">Sản phẩm</th>
              <th className="px-3 py-2 font-medium">Thương hiệu</th>
              <th className="px-3 py-2 font-medium">Danh mục</th>
              <th className="px-3 py-2 font-medium">Giá</th>
              <th className="px-3 py-2 font-medium">Tồn kho</th>
              <th className="px-3 py-2 font-medium">Trạng thái</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {!data && (
              <tr>
                <td colSpan={7} className="px-3 py-8 text-center text-zinc-500">
                  Đang tải...
                </td>
              </tr>
            )}
            {data?.items.length === 0 && (
              <tr>
                <td colSpan={7} className="px-3 py-8 text-center text-zinc-500">
                  Không có sản phẩm nào
                </td>
              </tr>
            )}
            {data?.items.map((p) => (
              <tr key={p._id} className="border-t border-zinc-100">
                <td className="px-3 py-2">
                  <div className="flex items-center gap-3">
                    <div className="h-11 w-11 shrink-0 overflow-hidden rounded-md border border-zinc-200 bg-zinc-50">
                      {p.images?.[0] && (
                        // eslint-disable-next-line @next/next/no-img-element -- thumbnail nhỏ
                        <img src={p.images[0].url} alt="" className="h-full w-full object-cover" />
                      )}
                    </div>
                    <div>
                      <p className="font-medium text-zinc-900">{p.name}</p>
                      <p className="text-xs text-zinc-500">
                        {p.variants.length} biến thể: {p.variants.map((v) => v.name).join(", ")}
                      </p>
                    </div>
                  </div>
                </td>
                <td className="px-3 py-2 text-zinc-700">{p.brand?.name ?? "—"}</td>
                <td className="px-3 py-2 text-zinc-700">{p.category?.name ?? "—"}</td>
                <td className="whitespace-nowrap px-3 py-2">{formatPriceRange(p.minPrice, p.maxPrice)}</td>
                <td className={`px-3 py-2 ${p.totalStock === 0 ? "font-medium text-red-600" : ""}`}>{p.totalStock}</td>
                <td className="px-3 py-2">
                  <button
                    type="button"
                    onClick={() => toggle(p)}
                    disabled={busyId === p._id}
                    title="Bấm để đổi trạng thái"
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                      p.isActive ? "bg-emerald-50 text-emerald-700" : "bg-zinc-100 text-zinc-600"
                    }`}
                  >
                    {p.isActive ? "Đang bán" : "Đang ẩn"}
                  </button>
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-right">
                  <Link href={`/admin/products/${p._id}/edit`} className="rounded px-2 py-1 text-zinc-700 hover:bg-zinc-100">
                    Sửa
                  </Link>
                  <button
                    type="button"
                    onClick={() => remove(p)}
                    disabled={busyId === p._id}
                    className="rounded px-2 py-1 text-red-600 hover:bg-red-50 disabled:opacity-50"
                  >
                    Xóa
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {data && data.totalPages > 1 && (
        <nav className="mt-4 flex items-center justify-between text-sm" aria-label="Phân trang">
          <span className="text-zinc-500">
            {data.total} sản phẩm · trang {data.page}/{data.totalPages}
          </span>
          <span className="flex gap-2">
            <button
              type="button"
              disabled={data.page <= 1}
              onClick={() => setQuery((q) => ({ ...q, page: q.page - 1 }))}
              className="rounded-lg border border-zinc-300 px-3 py-1 disabled:opacity-40"
            >
              ← Trước
            </button>
            <button
              type="button"
              disabled={data.page >= data.totalPages}
              onClick={() => setQuery((q) => ({ ...q, page: q.page + 1 }))}
              className="rounded-lg border border-zinc-300 px-3 py-1 disabled:opacity-40"
            >
              Sau →
            </button>
          </span>
        </nav>
      )}
    </div>
  );
}

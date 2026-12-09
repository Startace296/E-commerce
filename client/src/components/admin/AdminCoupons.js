"use client";

import { useEffect, useState } from "react";
import FormField from "@/components/ui/FormField";
import Pagination from "./Pagination";
import { adminCreateCoupon, adminDeleteCoupon, adminListCoupons, adminSetCouponActive, adminUpdateCoupon } from "@/services/adminOrder.service";
import { parseApiError } from "@/lib/api";
import { formatPrice } from "@/lib/format";
import { formatDateTime } from "@/lib/orders";

const PAGE_SIZE = 20;
export const COUPON_STATE = {
  active: { label: "Đang áp dụng", tone: "bg-emerald-100 text-emerald-800" },
  scheduled: { label: "Sắp áp dụng", tone: "bg-sky-100 text-sky-800" },
  expired: { label: "Hết hạn", tone: "bg-zinc-200 text-zinc-700" },
  "used-up": { label: "Hết lượt", tone: "bg-amber-100 text-amber-800" },
  inactive: { label: "Đã tắt", tone: "bg-zinc-200 text-zinc-700" },
};
const TABS = [
  { key: "", label: "Tất cả" },
  { key: "active", label: "Đang áp dụng" },
  { key: "expired", label: "Hết hạn" },
  { key: "inactive", label: "Đã tắt" },
];
const EMPTY = {
  code: "",
  description: "",
  type: "percent",
  value: "",
  maxDiscount: "",
  minSubtotal: "",
  startsAt: "",
  expiresAt: "",
  usageLimit: "",
  perUserLimit: "1",
  isActive: true,
  isPublic: false,
};

// Date <-> giá trị ô datetime-local (giờ máy người dùng)
const toLocalInput = (d) => {
  if (!d) return "";
  const x = new Date(d);
  const pad = (n) => String(n).padStart(2, "0");
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}T${pad(x.getHours())}:${pad(x.getMinutes())}`;
};
const fromLocalInput = (v) => (v ? new Date(v).toISOString() : null);
const numOrNull = (v) => (v === "" || v === null || v === undefined ? null : Number(v));

/** "Giảm 10% (tối đa 50.000 ₫)" / "Giảm 30.000 ₫" */
export function describeCoupon(c) {
  if (c.type === "percent") return `Giảm ${c.value}%${c.maxDiscount ? ` (tối đa ${formatPrice(c.maxDiscount)})` : ""}`;
  return `Giảm ${formatPrice(c.value)}`;
}

function CouponForm({ initial, onSaved, onCancel }) {
  const [form, setForm] = useState(
    initial
      ? {
          ...EMPTY,
          ...Object.fromEntries(Object.entries(initial).map(([k, v]) => [k, v ?? ""])),
          value: String(initial.value),
          startsAt: toLocalInput(initial.startsAt),
          expiresAt: toLocalInput(initial.expiresAt),
        }
      : EMPTY
  );
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => {
    const v = e.target.type === "checkbox" ? e.target.checked : e.target.value;
    setForm((f) => ({ ...f, [k]: k === "code" ? v.toUpperCase() : v }));
    setErrors((er) => ({ ...er, [k]: undefined }));
  };

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFormError("");
    const body = {
      code: form.code.trim(),
      description: form.description.trim(),
      type: form.type,
      value: numOrNull(form.value),
      maxDiscount: form.type === "percent" ? numOrNull(form.maxDiscount) : null,
      minSubtotal: numOrNull(form.minSubtotal) ?? 0,
      startsAt: fromLocalInput(form.startsAt),
      expiresAt: fromLocalInput(form.expiresAt),
      usageLimit: numOrNull(form.usageLimit),
      perUserLimit: numOrNull(form.perUserLimit),
      isActive: form.isActive,
      isPublic: form.isPublic,
    };
    try {
      const saved = initial ? await adminUpdateCoupon(initial._id, body) : await adminCreateCoupon(body);
      onSaved(saved, initial ? `Đã lưu mã ${saved.code}` : `Đã tạo mã ${saved.code}`);
    } catch (err) {
      const { message, fieldErrors } = parseApiError(err);
      setErrors(fieldErrors || {});
      setFormError(message);
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="rounded-xl border border-rose-200 bg-white p-5" aria-label={initial ? "Sửa mã giảm giá" : "Tạo mã giảm giá"}>
      <h2 className="font-semibold">{initial ? `Sửa mã ${initial.code}` : "Tạo mã giảm giá"}</h2>
      {formError && (
        <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {formError}
        </p>
      )}
      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <FormField id="coupon-code" label="Mã" value={form.code} onChange={set("code")} error={errors.code} hint="Chữ không dấu, số, - hoặc _" maxLength={30} />
        <div className="flex flex-col gap-1">
          <label htmlFor="coupon-type" className="text-sm font-medium text-zinc-800">
            Loại
          </label>
          <select id="coupon-type" value={form.type} onChange={set("type")} className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm">
            <option value="percent">Giảm theo %</option>
            <option value="fixed">Giảm số tiền</option>
          </select>
        </div>
        <FormField
          id="coupon-value"
          type="number"
          label={form.type === "percent" ? "Mức giảm (%)" : "Số tiền giảm (₫)"}
          value={form.value}
          onChange={set("value")}
          error={errors.value}
          min={1}
        />
        {form.type === "percent" && (
          <FormField id="coupon-max" type="number" label="Giảm tối đa (₫)" value={form.maxDiscount} onChange={set("maxDiscount")} error={errors.maxDiscount} hint="Trống = không giới hạn" />
        )}
        <FormField id="coupon-min" type="number" label="Đơn tối thiểu (₫)" value={form.minSubtotal} onChange={set("minSubtotal")} error={errors.minSubtotal} hint="Tạm tính, chưa gồm phí giao hàng" />
        <FormField id="coupon-starts" type="datetime-local" label="Bắt đầu" value={form.startsAt} onChange={set("startsAt")} error={errors.startsAt} hint="Trống = ngay bây giờ" />
        <FormField id="coupon-expires" type="datetime-local" label="Hết hạn" value={form.expiresAt} onChange={set("expiresAt")} error={errors.expiresAt} hint="Trống = không hết hạn" />
        <FormField id="coupon-limit" type="number" label="Tổng số lượt" value={form.usageLimit} onChange={set("usageLimit")} error={errors.usageLimit} hint="Trống = không giới hạn" />
        <FormField id="coupon-per-user" type="number" label="Số lượt mỗi khách" value={form.perUserLimit} onChange={set("perUserLimit")} error={errors.perUserLimit} hint="Trống = không giới hạn" />
        <FormField id="coupon-desc" label="Mô tả (khách thấy)" value={form.description} onChange={set("description")} error={errors.description} maxLength={200} />
      </div>
      <label className="mt-4 flex items-center gap-2 text-sm">
        <input type="checkbox" checked={form.isActive} onChange={set("isActive")} className="h-4 w-4 accent-rose-600" />
        Đang bật
      </label>
      <label className="mt-2 flex items-center gap-2 text-sm">
        <input type="checkbox" checked={form.isPublic} onChange={set("isPublic")} className="h-4 w-4 accent-rose-600" />
        Hiện ở trang thanh toán (khách thấy và bấm chọn được; tắt = mã riêng, ai biết mã mới dùng được)
      </label>
      <div className="mt-4 flex gap-2">
        <button type="submit" disabled={saving} className="rounded-lg bg-rose-600 px-5 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60">
          {saving ? "Đang lưu..." : initial ? "Lưu" : "Tạo mã"}
        </button>
        <button type="button" onClick={onCancel} className="rounded-lg px-4 py-2 text-sm text-zinc-600 hover:bg-zinc-100">
          Hủy
        </button>
      </div>
    </form>
  );
}

export default function AdminCoupons() {
  const [state, setState] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editing, setEditing] = useState(null); // null | "new" | coupon
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    adminListCoupons({ page, limit: PAGE_SIZE, ...(state && { state }) })
      .then((d) => !cancelled && setData(d))
      .catch((err) => !cancelled && setError(parseApiError(err).message));
    return () => {
      cancelled = true;
    };
  }, [state, page, version]);

  const reload = (message) => {
    setNotice(message);
    setError("");
    setVersion((v) => v + 1);
  };
  const run = async (fn, message) => {
    setNotice("");
    setError("");
    try {
      await fn();
      reload(message);
    } catch (err) {
      setError(parseApiError(err).message);
    }
  };

  return (
    <div className="flex flex-col gap-4">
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

      {editing ? (
        <CouponForm
          key={editing === "new" ? "new" : editing._id}
          initial={editing === "new" ? null : editing}
          onCancel={() => setEditing(null)}
          onSaved={(_, message) => {
            setEditing(null);
            reload(message);
          }}
        />
      ) : (
        <button type="button" onClick={() => setEditing("new")} className="self-start rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700">
          + Tạo mã giảm giá
        </button>
      )}

      <div className="flex flex-wrap gap-1 border-b border-zinc-200" role="tablist" aria-label="Lọc mã giảm giá">
        {TABS.map((t) => (
          <button
            key={t.key || "all"}
            type="button"
            role="tab"
            aria-selected={state === t.key}
            onClick={() => {
              setState(t.key);
              setPage(1);
            }}
            className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${
              state === t.key ? "border-rose-600 text-rose-700" : "border-transparent text-zinc-500 hover:text-zinc-800"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white">
        <table className="w-full min-w-[820px] text-sm">
          <thead className="bg-zinc-50 text-left text-xs font-medium uppercase tracking-wide text-zinc-500">
            <tr>
              <th className="px-4 py-3">Mã</th>
              <th className="px-4 py-3">Ưu đãi</th>
              <th className="px-4 py-3">Thời gian</th>
              <th className="px-4 py-3 text-right">Đã dùng</th>
              <th className="px-4 py-3">Trạng thái</th>
              <th className="px-4 py-3 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {!data && !error && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-zinc-400">
                  Đang tải...
                </td>
              </tr>
            )}
            {data?.items.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-zinc-500">
                  Chưa có mã giảm giá nào
                </td>
              </tr>
            )}
            {data?.items.map((c) => (
              <tr key={c._id} className="border-t border-zinc-100" data-testid="coupon-row">
                <td className="px-4 py-3">
                  <p className="font-mono font-semibold">
                    {c.code}
                    {c.isPublic && <span className="ml-2 rounded bg-sky-100 px-1.5 py-0.5 font-sans text-[11px] font-medium text-sky-800">Công khai</span>}
                  </p>
                  {c.description && <p className="text-xs text-zinc-500">{c.description}</p>}
                </td>
                <td className="px-4 py-3">
                  {describeCoupon(c)}
                  {c.minSubtotal > 0 && <p className="text-xs text-zinc-500">Đơn từ {formatPrice(c.minSubtotal)}</p>}
                </td>
                <td className="px-4 py-3 text-xs text-zinc-600">
                  {c.startsAt ? `Từ ${formatDateTime(c.startsAt)}` : "Từ khi tạo"}
                  <br />
                  {c.expiresAt ? `Đến ${formatDateTime(c.expiresAt)}` : "Không hết hạn"}
                </td>
                <td className="px-4 py-3 text-right tabular-nums">
                  {c.usedCount}
                  {c.usageLimit ? ` / ${c.usageLimit}` : ""}
                  {c.perUserLimit && <p className="text-xs text-zinc-500">{c.perUserLimit} lượt / khách</p>}
                </td>
                <td className="px-4 py-3">
                  <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${COUPON_STATE[c.state]?.tone}`}>{COUPON_STATE[c.state]?.label}</span>
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="flex justify-end gap-3 text-sm">
                    <button type="button" onClick={() => setEditing(c)} className="font-medium text-rose-600 hover:underline">
                      Sửa
                    </button>
                    <button
                      type="button"
                      onClick={() => run(() => adminSetCouponActive(c._id, !c.isActive), c.isActive ? `Đã tắt mã ${c.code}` : `Đã bật mã ${c.code}`)}
                      className="text-zinc-600 hover:underline"
                    >
                      {c.isActive ? "Tắt" : "Bật"}
                    </button>
                    {c.usedCount === 0 && (
                      <button
                        type="button"
                        onClick={() => window.confirm(`Xóa mã ${c.code}?`) && run(() => adminDeleteCoupon(c._id), `Đã xóa mã ${c.code}`)}
                        className="text-red-600 hover:underline"
                      >
                        Xóa
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {data && <Pagination page={page} totalPages={data.totalPages} total={data.total} limit={PAGE_SIZE} label="mã" onPage={setPage} />}
    </div>
  );
}

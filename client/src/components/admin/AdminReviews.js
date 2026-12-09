"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Pagination from "./Pagination";
import Stars from "@/components/ui/Stars";
import { adminListReviews, adminReplyReview, adminSetReviewHidden } from "@/services/adminOrder.service";
import { parseApiError } from "@/lib/api";
import { productUrl } from "@/lib/catalog";
import { formatDateTime } from "@/lib/orders";

const PAGE_SIZE = 20;
const MAX_REPLY = 1000;

// Câu trả lời của cửa hàng: xem / viết / sửa / xóa ngay trong thẻ đánh giá
function ReplyBox({ review, onSaved, onError }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(review.reply?.text ?? "");
  const [saving, setSaving] = useState(false);
  const save = async (value) => {
    setSaving(true);
    onError("");
    try {
      const { reply } = await adminReplyReview(review._id, value.trim());
      onSaved(reply, value.trim() ? "Đã lưu câu trả lời" : "Đã xóa câu trả lời");
      setEditing(false);
      setText(reply?.text ?? "");
    } catch (err) {
      onError(parseApiError(err).message);
    } finally {
      setSaving(false);
    }
  };

  if (editing) {
    const id = `reply-${review._id}`;
    return (
      <div className="mt-3 flex flex-col gap-2">
        <label htmlFor={id} className="text-xs font-medium text-zinc-700">
          Trả lời của cửa hàng (khách và mọi người xem sản phẩm đều thấy)
        </label>
        <textarea id={id} rows={3} maxLength={MAX_REPLY} value={text} onChange={(e) => setText(e.target.value)} className="rounded-lg border border-zinc-300 px-3 py-2 text-sm" />
        <div className="flex gap-2">
          <button
            type="button"
            disabled={saving || !text.trim()}
            onClick={() => save(text)}
            className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
          >
            {saving ? "Đang lưu..." : "Gửi trả lời"}
          </button>
          <button
            type="button"
            onClick={() => {
              setEditing(false);
              setText(review.reply?.text ?? "");
            }}
            className="rounded-lg px-3 py-1.5 text-xs text-zinc-600 hover:bg-zinc-100"
          >
            Hủy
          </button>
        </div>
      </div>
    );
  }
  if (review.reply) {
    return (
      <div className="mt-3 rounded-lg border-l-2 border-rose-300 bg-zinc-50 px-3 py-2" data-testid="admin-reply">
        <p className="text-xs font-semibold text-rose-700">
          Cửa hàng đã trả lời <span className="font-normal text-zinc-500">· {formatDateTime(review.reply.at)}</span>
        </p>
        <p className="mt-1 whitespace-pre-line text-zinc-700">{review.reply.text}</p>
        <div className="mt-1 flex gap-3 text-xs">
          <button type="button" onClick={() => setEditing(true)} className="font-medium text-rose-600 hover:underline">
            Sửa trả lời
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => window.confirm("Xóa câu trả lời này?") && save("")}
            className="text-zinc-500 hover:text-red-700"
          >
            Xóa trả lời
          </button>
        </div>
      </div>
    );
  }
  return (
    <button type="button" onClick={() => setEditing(true)} className="mt-3 text-xs font-medium text-rose-600 hover:underline">
      Trả lời
    </button>
  );
}
const TABS = [
  { key: "", label: "Tất cả", count: "all" },
  { key: "visible", label: "Đang hiện", count: "visible" },
  { key: "hidden", label: "Đã ẩn", count: "hidden" },
];

// Admin: xem đánh giá, ẩn đánh giá vi phạm (kèm lý do khách thấy) hoặc hiện lại
export default function AdminReviews() {
  const [status, setStatus] = useState("");
  const [rating, setRating] = useState("");
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    adminListReviews({ page, limit: PAGE_SIZE, ...(status && { status }), ...(rating && { rating }), ...(search && { q: search }) })
      .then((d) => !cancelled && setData(d))
      .catch((err) => !cancelled && setError(parseApiError(err).message));
    return () => {
      cancelled = true;
    };
  }, [status, rating, search, page, version]);

  const toggle = async (r) => {
    let reason = "";
    if (!r.isHidden) {
      reason = window.prompt("Lý do ẩn đánh giá (người viết sẽ thấy):", "Nội dung không phù hợp");
      if (reason === null) return;
    }
    setError("");
    setNotice("");
    try {
      await adminSetReviewHidden(r._id, { hidden: !r.isHidden, reason: reason.trim() });
      setNotice(r.isHidden ? "Đã hiện lại đánh giá" : "Đã ẩn đánh giá");
      setVersion((v) => v + 1);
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

      <div className="flex flex-wrap gap-1 border-b border-zinc-200" role="tablist" aria-label="Lọc đánh giá">
        {TABS.map((t) => (
          <button
            key={t.count}
            type="button"
            role="tab"
            aria-selected={status === t.key}
            onClick={() => {
              setStatus(t.key);
              setPage(1);
            }}
            className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${
              status === t.key ? "border-rose-600 text-rose-700" : "border-transparent text-zinc-500 hover:text-zinc-800"
            }`}
          >
            {t.label}
            {data && <span className="ml-1.5 rounded-full bg-zinc-100 px-1.5 text-xs text-zinc-600">{data.counts[t.count]}</span>}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        <form
          role="search"
          className="flex flex-1 gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setSearch(q.trim());
            setPage(1);
          }}
        >
          <label htmlFor="review-search" className="sr-only">
            Tìm đánh giá
          </label>
          <input
            id="review-search"
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Tên sản phẩm hoặc nội dung đánh giá"
            className="w-full max-w-md rounded-lg border border-zinc-300 px-3 py-2 text-sm"
          />
          <button type="submit" className="rounded-lg border border-zinc-300 px-4 py-2 text-sm hover:bg-zinc-50">
            Tìm
          </button>
        </form>
        <label className="flex items-center gap-2 text-sm text-zinc-600">
          Số sao
          <select
            value={rating}
            onChange={(e) => {
              setRating(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-zinc-300 bg-white px-2 py-2 text-sm"
          >
            <option value="">Tất cả</option>
            {[5, 4, 3, 2, 1].map((s) => (
              <option key={s} value={s}>
                {s} sao
              </option>
            ))}
          </select>
        </label>
      </div>

      <ul className="flex flex-col gap-3">
        {!data && !error && <li className="h-24 animate-pulse rounded-xl bg-zinc-100" />}
        {data?.items.length === 0 && <li className="rounded-xl border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-500">Không có đánh giá nào</li>}
        {data?.items.map((r) => (
          <li key={r._id} className={`rounded-xl border bg-white p-4 text-sm ${r.isHidden ? "border-zinc-300 opacity-75" : "border-zinc-200"}`} data-testid="admin-review">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                {r.product ? (
                  <Link href={productUrl(r.product.slug)} className="font-medium hover:text-rose-700" target="_blank">
                    {r.product.name}
                  </Link>
                ) : (
                  <span className="text-zinc-500">(sản phẩm đã xóa)</span>
                )}
                <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-zinc-500">
                  <Stars value={r.rating} size={13} />
                  <span>
                    {r.user?.name ?? "(tài khoản đã xóa)"}
                    {r.user?.email ? ` · ${r.user.email}` : ""} · {formatDateTime(r.createdAt)}
                    {r.variantName ? ` · ${r.variantName}` : ""}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-3">
                {r.isHidden && <span className="rounded-full bg-zinc-200 px-2.5 py-0.5 text-xs font-medium text-zinc-700">Đã ẩn</span>}
                <button
                  type="button"
                  onClick={() => toggle(r)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                    r.isHidden ? "border-zinc-300 hover:bg-zinc-50" : "border-red-300 text-red-700 hover:bg-red-50"
                  }`}
                >
                  {r.isHidden ? "Hiện lại" : "Ẩn đánh giá"}
                </button>
              </div>
            </div>
            {r.comment && <p className="mt-2 whitespace-pre-line text-zinc-700">{r.comment}</p>}
            {r.images?.length > 0 && (
              <div className="mt-2 flex gap-2">
                {r.images.map((img) => (
                  <a key={img.url} href={img.url} target="_blank" rel="noreferrer" className="block h-16 w-16 overflow-hidden rounded-lg border border-zinc-200">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={img.url} alt="Ảnh đánh giá" className="h-full w-full object-cover" />
                  </a>
                ))}
              </div>
            )}
            {r.isHidden && r.hiddenReason && <p className="mt-2 text-xs text-zinc-500">Lý do ẩn: {r.hiddenReason}</p>}
            <ReplyBox
              key={r.reply?.at ?? "none"}
              review={r}
              onError={setError}
              onSaved={(reply, message) => {
                setData((d) => ({ ...d, items: d.items.map((x) => (x._id === r._id ? { ...x, reply } : x)) }));
                setNotice(message);
              }}
            />
          </li>
        ))}
      </ul>
      {data && <Pagination page={page} totalPages={data.totalPages} total={data.total} limit={PAGE_SIZE} label="đánh giá" onPage={setPage} />}
    </div>
  );
}

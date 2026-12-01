"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import Stars, { formatRating } from "@/components/ui/Stars";
import { createReview, deleteReview, getMyReview, listReviews, updateReview, uploadReviewImage } from "@/services/review.service";
import { useAuthStore } from "@/store/authStore";
import { parseApiError } from "@/lib/api";
import { loginUrl } from "@/lib/redirect";

const PAGE_SIZE = 5;
const MAX_IMAGES = 3;
const MAX_TEXT = 1000;
const FILTERS = [
  { key: "all", label: "Tất cả" },
  ...[5, 4, 3, 2, 1].map((s) => ({ key: String(s), label: `${s} sao`, rating: s })),
  { key: "images", label: "Có ảnh" },
];
const RATING_WORDS = { 1: "Rất tệ", 2: "Tệ", 3: "Bình thường", 4: "Tốt", 5: "Rất tốt" };

const dateFmt = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short" });

function filterParams(key) {
  if (key === "images") return { withImages: 1 };
  if (key !== "all") return { rating: Number(key) };
  return {};
}

// Tổng hợp: điểm lớn + thanh phân bố từng mức sao (bấm để lọc)
function Summary({ summary, active, onFilter }) {
  return (
    <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
      <div className="text-center sm:w-40">
        <p className="text-5xl font-semibold tracking-tight text-zinc-900" data-testid="rating-average">
          {summary.count ? formatRating(summary.average) : "–"}
        </p>
        <Stars value={summary.average} size={18} className="mt-1" />
        <p className="mt-1 text-sm text-zinc-500">{summary.count} đánh giá</p>
      </div>
      <ul className="flex flex-1 flex-col gap-1.5">
        {[5, 4, 3, 2, 1].map((s) => {
          const n = summary.distribution[s] ?? 0;
          const pct = summary.count ? (n / summary.count) * 100 : 0;
          return (
            <li key={s}>
              <button
                type="button"
                onClick={() => onFilter(String(s))}
                aria-pressed={active === String(s)}
                className="flex w-full items-center gap-2 rounded text-sm hover:bg-zinc-50"
              >
                <span className="w-10 shrink-0 text-left tabular-nums text-zinc-600">{s} sao</span>
                <span className="h-2 flex-1 rounded-full bg-zinc-100" aria-hidden>
                  <span className="block h-2 rounded-full bg-amber-400" style={{ width: `${pct}%` }} />
                </span>
                <span className="w-8 shrink-0 text-right tabular-nums text-zinc-500" data-testid={`dist-${s}`}>
                  {n}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function ReviewItem({ review }) {
  return (
    <li className="py-4" data-testid="review">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-medium text-zinc-900">{review.author}</span>
        <Stars value={review.rating} size={14} />
        <span className="text-xs text-zinc-500">
          {dateFmt.format(new Date(review.createdAt))}
          {review.variantName ? ` · Phân loại: ${review.variantName}` : ""}
          {review.edited ? " · Đã sửa" : ""}
        </span>
      </div>
      {review.comment && <p className="mt-2 whitespace-pre-line text-sm text-zinc-700">{review.comment}</p>}
      {review.images?.length > 0 && (
        <div className="mt-2 flex gap-2">
          {review.images.map((img) => (
            <a key={img.url} href={img.url} target="_blank" rel="noreferrer" className="block h-20 w-20 overflow-hidden rounded-lg border border-zinc-200">
              {/* Ảnh khách gửi: dùng <img> thường, không qua tối ưu ảnh của Next */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={img.url} alt="Ảnh khách gửi kèm đánh giá" className="h-full w-full object-cover" loading="lazy" />
            </a>
          ))}
        </div>
      )}
      {review.reply && (
        <div className="mt-3 rounded-lg border-l-2 border-rose-300 bg-zinc-50 px-3 py-2 text-sm" data-testid="review-reply">
          <p className="text-xs font-semibold text-rose-700">
            Phản hồi từ Cosmetics Shop <span className="font-normal text-zinc-500">· {dateFmt.format(new Date(review.reply.at))}</span>
          </p>
          <p className="mt-1 whitespace-pre-line text-zinc-700">{review.reply.text}</p>
        </div>
      )}
    </li>
  );
}

// Chọn số sao: nhóm radio (dùng được bằng bàn phím: ← → đổi số sao)
function StarPicker({ value, onChange, error }) {
  return (
    <fieldset>
      <legend className="text-sm font-medium text-zinc-800">Bạn chấm sản phẩm này mấy sao?</legend>
      <div className="mt-1 flex items-center gap-1" role="radiogroup">
        {[1, 2, 3, 4, 5].map((s) => (
          <label key={s} className="cursor-pointer">
            <input
              type="radio"
              name="rating"
              value={s}
              checked={value === s}
              onChange={() => onChange(s)}
              className="peer sr-only"
              aria-label={`${s} sao: ${RATING_WORDS[s]}`}
            />
            <svg
              width={30}
              height={30}
              viewBox="0 0 20 20"
              aria-hidden
              className={`rounded peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-rose-500 ${
                s <= value ? "text-amber-400" : "text-zinc-300 hover:text-amber-200"
              }`}
              fill="currentColor"
            >
              <path d="M10 1.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L10 14.9l-5.2 2.8 1-5.9L1.5 7.7l5.9-.8L10 1.5z" />
            </svg>
          </label>
        ))}
        {value > 0 && <span className="ml-2 text-sm text-zinc-600">{RATING_WORDS[value]}</span>}
      </div>
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </fieldset>
  );
}

function ReviewForm({ slug, initial, onSaved, onCancel }) {
  const [rating, setRating] = useState(initial?.rating ?? 0);
  const [comment, setComment] = useState(initial?.comment ?? "");
  const [images, setImages] = useState(initial?.images ?? []);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const fileRef = useRef(null);

  const onFiles = async (e) => {
    const files = [...e.target.files].slice(0, MAX_IMAGES - images.length);
    e.target.value = "";
    if (!files.length) return;
    setUploading(true);
    setFormError("");
    try {
      for (const f of files) {
        const img = await uploadReviewImage(f);
        setImages((list) => [...list, img].slice(0, MAX_IMAGES));
      }
    } catch (err) {
      setFormError(parseApiError(err).message);
    } finally {
      setUploading(false);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!rating) {
      setErrors({ rating: "Vui lòng chọn số sao" });
      return;
    }
    setSaving(true);
    setErrors({});
    setFormError("");
    const body = { rating, comment: comment.trim(), images };
    try {
      const saved = initial ? await updateReview(initial._id, body) : await createReview(slug, body);
      onSaved(saved, initial ? "Đã cập nhật đánh giá." : "Cảm ơn bạn đã đánh giá!");
    } catch (err) {
      const { message, fieldErrors } = parseApiError(err);
      setErrors(fieldErrors || {});
      setFormError(message);
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4 rounded-xl border border-zinc-200 bg-zinc-50/60 p-4" aria-label="Viết đánh giá">
      {formError && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {formError}
        </p>
      )}
      <StarPicker value={rating} onChange={setRating} error={errors.rating} />
      <div>
        <label htmlFor="review-comment" className="text-sm font-medium text-zinc-800">
          Nhận xét (không bắt buộc)
        </label>
        <textarea
          id="review-comment"
          rows={4}
          maxLength={MAX_TEXT}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="Sản phẩm dùng thế nào? Hợp với loại da nào?"
          className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
        />
        <p className="text-right text-xs text-zinc-500">
          {comment.length}/{MAX_TEXT}
        </p>
        {errors.comment && <p className="text-xs text-red-600">{errors.comment}</p>}
      </div>
      <div>
        <p className="text-sm font-medium text-zinc-800">Ảnh (tối đa {MAX_IMAGES})</p>
        <div className="mt-1 flex flex-wrap gap-2">
          {images.map((img) => (
            <div key={img.publicId || img.url} className="relative h-20 w-20 overflow-hidden rounded-lg border border-zinc-200">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={img.url} alt="" className="h-full w-full object-cover" />
              <button
                type="button"
                onClick={() => setImages((list) => list.filter((i) => i !== img))}
                className="absolute right-1 top-1 rounded-full bg-black/60 px-1.5 text-xs text-white"
                aria-label="Bỏ ảnh"
              >
                ×
              </button>
            </div>
          ))}
          {images.length < MAX_IMAGES && (
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
              className="flex h-20 w-20 items-center justify-center rounded-lg border border-dashed border-zinc-300 text-xs text-zinc-500 hover:border-rose-300 disabled:opacity-60"
            >
              {uploading ? "Đang tải..." : "+ Thêm ảnh"}
            </button>
          )}
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={onFiles} aria-label="Chọn ảnh" />
        </div>
        {errors.images && <p className="mt-1 text-xs text-red-600">{errors.images}</p>}
      </div>
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={saving || uploading}
          className="rounded-lg bg-rose-600 px-5 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
        >
          {saving ? "Đang gửi..." : initial ? "Lưu đánh giá" : "Gửi đánh giá"}
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel} className="rounded-lg px-4 py-2 text-sm text-zinc-600 hover:bg-zinc-100">
            Hủy
          </button>
        )}
      </div>
    </form>
  );
}

// Phần của khách đang xem: chưa đăng nhập / chưa mua / viết mới / đánh giá của mình (sửa, xóa)
function MyReview({ slug, onChanged }) {
  const status = useAuthStore((s) => s.status);
  const pathname = usePathname();
  const [state, setState] = useState(null);
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (status !== "authenticated") return;
    let cancelled = false;
    getMyReview(slug)
      .then((s) => !cancelled && setState(s))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [slug, status]);

  if (status === "loading") return null;
  if (status !== "authenticated") {
    return (
      <p className="rounded-lg bg-zinc-50 px-4 py-3 text-sm text-zinc-600">
        <Link href={loginUrl(`${pathname}#reviews`)} className="font-medium text-rose-600 hover:underline">
          Đăng nhập
        </Link>{" "}
        để đánh giá sản phẩm bạn đã mua.
      </p>
    );
  }
  if (!state) return null;

  const saved = (review, message) => {
    setState({ canReview: false, review, reason: "" });
    setEditing(false);
    setNotice(message);
    onChanged();
  };
  const remove = async () => {
    if (!window.confirm("Xóa đánh giá của bạn?")) return;
    try {
      await deleteReview(state.review._id);
      setState({ canReview: true, review: null, reason: "" });
      setNotice("Đã xóa đánh giá.");
      onChanged();
    } catch (err) {
      setError(parseApiError(err).message);
    }
  };

  return (
    <div className="flex flex-col gap-3" data-testid="my-review">
      {notice && (
        <p role="status" className="rounded-lg bg-emerald-50 px-4 py-2 text-sm text-emerald-800">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">
          {error}
        </p>
      )}
      {state.canReview && <ReviewForm slug={slug} onSaved={saved} />}
      {!state.canReview && !state.review && <p className="rounded-lg bg-zinc-50 px-4 py-3 text-sm text-zinc-600">{state.reason}</p>}
      {state.review &&
        (editing ? (
          <ReviewForm slug={slug} initial={state.review} onSaved={saved} onCancel={() => setEditing(false)} />
        ) : (
          <div className="rounded-xl border border-rose-200 bg-rose-50/40 px-4">
            <p className="pt-3 text-xs font-semibold uppercase tracking-wide text-rose-700">Đánh giá của bạn</p>
            {state.review.isHidden && (
              <p className="mt-1 text-xs text-zinc-600">
                Đánh giá đang bị ẩn{state.review.hiddenReason ? `: ${state.review.hiddenReason}` : ""}.
              </p>
            )}
            <ul>
              <ReviewItem review={state.review} />
            </ul>
            <div className="flex gap-3 pb-3 text-sm">
              <button type="button" onClick={() => setEditing(true)} className="font-medium text-rose-600 hover:underline">
                Sửa
              </button>
              <button type="button" onClick={remove} className="text-zinc-500 hover:text-red-700">
                Xóa
              </button>
            </div>
          </div>
        ))}
    </div>
  );
}

/** Mục "Đánh giá" trên trang sản phẩm (id="reviews" để link từ trang đơn hàng nhảy tới) */
export default function ProductReviews({ slug }) {
  const [filter, setFilter] = useState("all");
  const [data, setData] = useState(null); // { items, page, totalPages, total, summary }
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0); // tăng khi khách viết / sửa / xóa đánh giá -> tải lại

  useEffect(() => {
    let cancelled = false;
    listReviews(slug, { page: 1, limit: PAGE_SIZE, ...filterParams(filter) })
      .then((d) => {
        if (cancelled) return;
        setData(d);
        setError("");
      })
      .catch((err) => !cancelled && setError(parseApiError(err).message));
    return () => {
      cancelled = true;
    };
  }, [slug, filter, version]);

  const loadMore = useCallback(async () => {
    setLoadingMore(true);
    try {
      const next = await listReviews(slug, { page: data.page + 1, limit: PAGE_SIZE, ...filterParams(filter) });
      setData((d) => ({ ...next, items: [...d.items, ...next.items] }));
    } catch (err) {
      setError(parseApiError(err).message);
    } finally {
      setLoadingMore(false);
    }
  }, [slug, filter, data]);

  return (
    <section id="reviews" aria-labelledby="reviews-heading" className="mt-10 scroll-mt-20 rounded-2xl border border-zinc-200 bg-white p-5">
      <h2 id="reviews-heading" className="text-xl font-semibold tracking-tight">
        Đánh giá sản phẩm
      </h2>

      {error && (
        <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      {data && (
        <div className="mt-4 flex flex-col gap-5">
          <Summary summary={data.summary} active={filter} onFilter={setFilter} />
          <MyReview slug={slug} onChanged={() => setVersion((v) => v + 1)} />

          {data.summary.count > 0 && (
            <div className="flex flex-wrap gap-2" role="group" aria-label="Lọc đánh giá">
              {FILTERS.map((f) => (
                <button
                  key={f.key}
                  type="button"
                  aria-pressed={filter === f.key}
                  onClick={() => setFilter(f.key)}
                  className={`rounded-full border px-3 py-1 text-sm ${
                    filter === f.key ? "border-rose-600 bg-rose-50 font-medium text-rose-700" : "border-zinc-300 hover:bg-zinc-50"
                  }`}
                >
                  {f.label}
                  {f.key === "images" && ` (${data.summary.withImages})`}
                  {f.rating && ` (${data.summary.distribution[f.rating] ?? 0})`}
                </button>
              ))}
            </div>
          )}

          {data.items.length ? (
            <ul className="divide-y divide-zinc-100">
              {data.items.map((r) => (
                <ReviewItem key={r._id} review={r} />
              ))}
            </ul>
          ) : (
            <p className="py-6 text-center text-sm text-zinc-500">
              {data.summary.count ? "Không có đánh giá nào khớp bộ lọc." : "Chưa có đánh giá nào. Hãy là người đầu tiên!"}
            </p>
          )}

          {data.page < data.totalPages && (
            <button
              type="button"
              onClick={loadMore}
              disabled={loadingMore}
              className="self-center rounded-lg border border-zinc-300 px-5 py-2 text-sm font-medium hover:bg-zinc-50 disabled:opacity-60"
            >
              {loadingMore ? "Đang tải..." : `Xem thêm đánh giá (${data.total - data.items.length})`}
            </button>
          )}
        </div>
      )}
    </section>
  );
}

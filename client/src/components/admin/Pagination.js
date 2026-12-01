"use client";

// Các số trang cần hiện: đầu, cuối, quanh trang hiện tại; khoảng trống thành "…"
// 1 … 4 5 [6] 7 8 … 40
export function pageItems(page, totalPages, around = 2) {
  const pages = new Set([1, totalPages]);
  for (let p = page - around; p <= page + around; p++) if (p >= 1 && p <= totalPages) pages.add(p);
  const sorted = [...pages].sort((a, b) => a - b);
  const items = [];
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1] === 2) items.push(p - 1); // chỉ thiếu 1 số thì hiện luôn số đó
    else if (i > 0 && p - sorted[i - 1] > 2) items.push("…");
    items.push(p);
  });
  return items;
}

/**
 * Phân trang có số trang: "Hiển thị 21–40 trong 1.234", nút Trước / Sau, chọn số dòng mỗi trang.
 */
export default function Pagination({ page, totalPages, total, limit, pageSizes = [20, 50, 100], onPage, onLimit, label = "kết quả" }) {
  if (!total) return null;
  const from = (page - 1) * limit + 1;
  const to = Math.min(page * limit, total);
  const btn = "min-w-9 rounded-lg border px-2.5 py-1.5 text-sm tabular-nums disabled:opacity-40";

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-zinc-600">
      <p data-testid="pagination-summary">
        {from <= total ? (
          <>
            Hiển thị <span className="font-medium tabular-nums text-zinc-900">{from.toLocaleString("vi-VN")}–{to.toLocaleString("vi-VN")}</span> trong{" "}
            <span className="font-medium tabular-nums text-zinc-900">{total.toLocaleString("vi-VN")}</span> {label}
          </>
        ) : (
          <>Trang {page} không có dữ liệu</>
        )}
      </p>

      {totalPages > 1 && (
        <nav aria-label="Phân trang" className="flex flex-wrap items-center gap-1">
          <button type="button" className={`${btn} border-zinc-300`} disabled={page <= 1} onClick={() => onPage(page - 1)}>
            ← Trước
          </button>
          {pageItems(Math.min(page, totalPages), totalPages).map((p, i) =>
            p === "…" ? (
              <span key={`gap-${i}`} className="px-1 text-zinc-400" aria-hidden>
                …
              </span>
            ) : (
              <button
                key={p}
                type="button"
                aria-label={`Trang ${p}`}
                aria-current={p === page ? "page" : undefined}
                onClick={() => p !== page && onPage(p)}
                className={`${btn} ${p === page ? "border-rose-600 bg-rose-50 font-semibold text-rose-700" : "border-zinc-300 hover:bg-zinc-50"}`}
              >
                {p}
              </button>
            )
          )}
          <button type="button" className={`${btn} border-zinc-300`} disabled={page >= totalPages} onClick={() => onPage(page + 1)}>
            Sau →
          </button>
        </nav>
      )}

      {onLimit && (
        <label className="flex items-center gap-2">
          Mỗi trang
          <select value={limit} onChange={(e) => onLimit(Number(e.target.value))} className="rounded-lg border border-zinc-300 bg-white px-2 py-1.5 text-sm">
            {pageSizes.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}

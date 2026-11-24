import Link from "next/link";
import { listUrl } from "@/lib/catalog";

// Các số trang cần hiện: trang đầu, cuối, và 1 trang hai bên trang hiện tại; "…" cho khoảng trống
export function pageItems(page, totalPages) {
  const pages = new Set([1, totalPages, page - 1, page, page + 1]);
  const sorted = [...pages].filter((p) => p >= 1 && p <= totalPages).sort((a, b) => a - b);
  const items = [];
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1] > 1) items.push("…");
    items.push(p);
  });
  return items;
}

export default function Pagination({ filters, page, totalPages }) {
  if (totalPages <= 1) return null;
  const href = (p) => listUrl(filters, { page: p });
  const base = "flex h-9 min-w-9 items-center justify-center rounded-lg border px-3 text-sm";

  return (
    <nav aria-label="Phân trang" className="mt-8 flex flex-wrap items-center justify-center gap-1.5">
      {page > 1 ? (
        <Link href={href(page - 1)} className={`${base} border-zinc-300 hover:bg-zinc-50`} rel="prev">
          ← Trước
        </Link>
      ) : (
        <span className={`${base} border-zinc-200 text-zinc-300`}>← Trước</span>
      )}
      {pageItems(page, totalPages).map((p, i) =>
        p === "…" ? (
          <span key={`gap-${i}`} className="px-1 text-zinc-400">
            …
          </span>
        ) : (
          <Link
            key={p}
            href={href(p)}
            aria-current={p === page ? "page" : undefined}
            className={`${base} ${p === page ? "border-rose-600 bg-rose-600 font-semibold text-white" : "border-zinc-300 hover:bg-zinc-50"}`}
          >
            {p}
          </Link>
        )
      )}
      {page < totalPages ? (
        <Link href={href(page + 1)} className={`${base} border-zinc-300 hover:bg-zinc-50`} rel="next">
          Sau →
        </Link>
      ) : (
        <span className={`${base} border-zinc-200 text-zinc-300`}>Sau →</span>
      )}
    </nav>
  );
}

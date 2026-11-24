"use client";

import { useRouter } from "next/navigation";
import { SORT_OPTIONS, listUrl } from "@/lib/catalog";

// Chọn cách sắp xếp: đổi URL (?sort=...), giữ nguyên các bộ lọc khác, về trang 1
export default function SortSelect({ filters }) {
  const router = useRouter();
  return (
    <label className="flex items-center gap-2 text-sm text-zinc-600">
      Sắp xếp
      <select
        value={filters.sort}
        onChange={(e) => router.push(listUrl(filters, { sort: e.target.value }), { scroll: false })}
        className="rounded-lg border border-zinc-300 bg-white px-2 py-1.5 text-sm text-zinc-900"
      >
        {SORT_OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

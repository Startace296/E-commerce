"use client";

import { useState } from "react";

// Ô chọn số lượng [-] n [+].
// - Nút -/+ : báo onChange ngay
// - Gõ trực tiếp: chỉ báo onChange khi rời ô hoặc nhấn Enter (giỏ hàng không gọi API cho từng phím),
//   giá trị ngoài khoảng được kéo về [min, max]
export default function QuantityStepper({ value, onChange, min = 1, max = 99, disabled = false, label = "Số lượng" }) {
  const [draft, setDraft] = useState(null); // chuỗi đang gõ; null = hiển thị value
  // "Số lượng Toner Cocoon" -> "Giảm số lượng Toner Cocoon" (chỉ viết thường chữ đầu, giữ tên sản phẩm)
  const action = `${label[0].toLowerCase()}${label.slice(1)}`;
  const upper = Math.max(min, max);
  const clamp = (n) => Math.min(Math.max(Number.isFinite(n) ? Math.trunc(n) : value, min), upper);

  const commit = () => {
    if (draft === null) return;
    const next = clamp(draft.trim() === "" ? value : Number(draft));
    setDraft(null);
    if (next !== value) onChange(next);
  };

  const btn =
    "flex h-9 w-9 items-center justify-center text-lg text-zinc-700 transition hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-40";

  return (
    <div className="inline-flex items-center overflow-hidden rounded-lg border border-zinc-300 bg-white">
      <button
        type="button"
        onClick={() => onChange(clamp(value - 1))}
        disabled={disabled || value <= min}
        aria-label={`Giảm ${action}`}
        className={btn}
      >
        −
      </button>
      <input
        type="number"
        inputMode="numeric"
        aria-label={label}
        value={draft ?? value}
        min={min}
        max={upper}
        disabled={disabled}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commit();
          }
        }}
        className="h-9 w-12 border-x border-zinc-200 text-center text-sm [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
      />
      <button
        type="button"
        onClick={() => onChange(clamp(value + 1))}
        disabled={disabled || value >= upper}
        aria-label={`Tăng ${action}`}
        className={btn}
      >
        +
      </button>
    </div>
  );
}

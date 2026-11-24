"use client";

import { useState } from "react";
import CatalogImage from "@/components/ui/CatalogImage";

// Ảnh lớn + dãy ảnh nhỏ. Bấm ảnh nhỏ hoặc mũi tên để đổi ảnh lớn.
export default function ProductGallery({ images = [], name }) {
  const [index, setIndex] = useState(0);
  const count = images.length;
  const current = images[Math.min(index, count - 1)];
  const go = (delta) => setIndex((i) => (i + delta + count) % count);

  if (!count) {
    return (
      <div className="flex aspect-square items-center justify-center rounded-2xl bg-zinc-100 text-sm text-zinc-400">
        Chưa có ảnh
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="relative aspect-square overflow-hidden rounded-2xl border border-zinc-200 bg-zinc-50">
        <CatalogImage
          key={current.url}
          src={current.url}
          alt={`${name} - ảnh ${index + 1}/${count}`}
          fill
          priority={index === 0}
          sizes="(min-width: 1024px) 560px, 100vw"
          className="object-cover"
        />
        {count > 1 && (
          <>
            <button
              type="button"
              onClick={() => go(-1)}
              aria-label="Ảnh trước"
              className="absolute left-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-zinc-700 shadow hover:bg-white"
            >
              ←
            </button>
            <button
              type="button"
              onClick={() => go(1)}
              aria-label="Ảnh sau"
              className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-zinc-700 shadow hover:bg-white"
            >
              →
            </button>
            <span className="absolute bottom-2 right-2 rounded-full bg-black/50 px-2 py-0.5 text-xs text-white">
              {index + 1}/{count}
            </span>
          </>
        )}
      </div>

      {count > 1 && (
        <ul className="grid grid-cols-5 gap-2" aria-label="Chọn ảnh">
          {images.map((img, i) => (
            <li key={img.url}>
              <button
                type="button"
                onClick={() => setIndex(i)}
                aria-label={`Xem ảnh ${i + 1}`}
                aria-current={i === index ? "true" : undefined}
                className={`relative block aspect-square w-full overflow-hidden rounded-lg border-2 ${
                  i === index ? "border-rose-500" : "border-transparent opacity-70 hover:opacity-100"
                }`}
              >
                <CatalogImage src={img.url} alt="" fill sizes="96px" className="object-cover" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

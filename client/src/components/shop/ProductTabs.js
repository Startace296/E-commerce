"use client";

import { useId, useRef, useState } from "react";

// Tab Mô tả / Thành phần / Cách dùng. Theo mẫu WAI-ARIA Tabs: phím ← → Home End để đổi tab.
// Nội dung là văn bản thuần, giữ nguyên xuống dòng (whitespace-pre-line), không render HTML.
export function buildTabs(product) {
  return [
    { key: "description", label: "Mô tả", content: product.description },
    { key: "ingredients", label: "Thành phần", content: product.ingredients },
    { key: "usage", label: "Cách dùng", content: product.usage },
  ];
}

export default function ProductTabs({ product }) {
  const tabs = buildTabs(product);
  const [active, setActive] = useState(0);
  const id = useId();
  const refs = useRef([]);

  const focusTab = (i) => {
    const next = (i + tabs.length) % tabs.length;
    setActive(next);
    refs.current[next]?.focus();
  };

  const onKeyDown = (e) => {
    const keys = { ArrowRight: active + 1, ArrowLeft: active - 1, Home: 0, End: tabs.length - 1 };
    if (e.key in keys) {
      e.preventDefault();
      focusTab(keys[e.key]);
    }
  };

  return (
    <div>
      <div role="tablist" aria-label="Thông tin sản phẩm" className="flex gap-1 border-b border-zinc-200" onKeyDown={onKeyDown}>
        {tabs.map((t, i) => (
          <button
            key={t.key}
            ref={(el) => (refs.current[i] = el)}
            id={`${id}-tab-${t.key}`}
            type="button"
            role="tab"
            aria-selected={i === active}
            aria-controls={`${id}-panel-${t.key}`}
            tabIndex={i === active ? 0 : -1}
            onClick={() => setActive(i)}
            className={`-mb-px border-b-2 px-4 py-2.5 text-sm font-medium transition ${
              i === active ? "border-rose-600 text-rose-700" : "border-transparent text-zinc-500 hover:text-zinc-800"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tabs.map((t, i) => (
        <div
          key={t.key}
          id={`${id}-panel-${t.key}`}
          role="tabpanel"
          aria-labelledby={`${id}-tab-${t.key}`}
          hidden={i !== active}
          tabIndex={0}
          className="whitespace-pre-line py-5 text-sm leading-relaxed text-zinc-700"
        >
          {t.content?.trim() ? t.content : <span className="text-zinc-400">Đang cập nhật.</span>}
        </div>
      ))}
    </div>
  );
}

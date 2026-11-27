"use client";

import { useState } from "react";
import { formatPrice } from "@/lib/format";
import { defaultVariant, discountPercent, stockStatus } from "@/lib/catalog";
import AddToCart from "@/components/cart/AddToCart";

const TONE = {
  in: "text-emerald-700",
  low: "text-amber-700",
  out: "text-zinc-500",
};

// Chọn biến thể (dung tích / màu): đổi giá, giá gốc, % giảm, tồn kho, SKU theo biến thể đang chọn,
// rồi chọn số lượng và thêm vào giỏ.
export default function ProductPurchase({ product }) {
  const [selectedId, setSelectedId] = useState(() => defaultVariant(product)?._id);
  const variant = product.variants.find((v) => v._id === selectedId) || product.variants[0];
  const discount = discountPercent(variant);
  const stock = stockStatus(variant.stock);

  return (
    <div className="flex flex-col gap-5">
      <div data-testid="price-box">
        <div className="flex flex-wrap items-baseline gap-3">
          <p className="text-3xl font-semibold text-rose-700" data-testid="price">
            {formatPrice(variant.price)}
          </p>
          {discount > 0 && (
            <>
              <p className="text-base text-zinc-400 line-through" data-testid="compare-price">
                {formatPrice(variant.compareAtPrice)}
              </p>
              <span className="rounded bg-rose-100 px-2 py-0.5 text-sm font-semibold text-rose-700">-{discount}%</span>
            </>
          )}
        </div>
      </div>

      <fieldset>
        <legend className="mb-2 text-sm font-medium text-zinc-800">
          {product.variants.length > 1 ? "Chọn phân loại" : "Phân loại"}: <span className="font-semibold">{variant.name}</span>
        </legend>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Phân loại">
          {product.variants.map((v) => {
            const active = v._id === variant._id;
            const soldOut = !(v.stock > 0);
            return (
              <button
                key={v._id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setSelectedId(v._id)}
                className={`min-w-16 rounded-lg border px-3 py-2 text-sm transition ${
                  active
                    ? "border-rose-600 bg-rose-50 font-semibold text-rose-700"
                    : "border-zinc-300 bg-white text-zinc-700 hover:border-rose-300"
                } ${soldOut ? "text-zinc-400 line-through decoration-zinc-400" : ""}`}
              >
                {v.name}
              </button>
            );
          })}
        </div>
      </fieldset>

      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="text-zinc-500">Tình trạng</dt>
        <dd className={`font-medium ${TONE[stock.tone]}`} data-testid="stock">
          {stock.label}
        </dd>
        <dt className="text-zinc-500">Mã sản phẩm</dt>
        <dd className="font-mono text-zinc-700" data-testid="sku">
          {variant.sku}
        </dd>
      </dl>

      {/* key: đổi biến thể thì số lượng và thông báo về lại ban đầu */}
      <AddToCart key={variant._id} product={product} variant={variant} />
    </div>
  );
}

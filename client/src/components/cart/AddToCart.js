"use client";

import { useState } from "react";
import Link from "next/link";
import QuantityStepper from "./QuantityStepper";
import { useAuthStore } from "@/store/authStore";
import { useCartStore } from "@/store/cartStore";
import { addToCart } from "@/services/shop.service";
import { parseApiError } from "@/lib/api";
import { guestCart } from "@/lib/guestCart";

const MAX_PER_LINE = 99;

// Chọn số lượng + "Thêm vào giỏ hàng" cho biến thể đang chọn.
// Chưa đăng nhập: lưu vào giỏ ở trình duyệt (gộp vào tài khoản khi đăng nhập).
// Tồn kho hiển thị có thể cũ (trang được cache ~1 phút): server luôn kiểm tra lại khi thêm /
// khi xem giỏ / khi đặt hàng.
export default function AddToCart({ product, variant }) {
  const status = useAuthStore((s) => s.status);
  const syncFrom = useCartStore((s) => s.syncFrom);
  const setCount = useCartStore((s) => s.setCount);
  const [quantity, setQuantity] = useState(1);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState(null); // { type: "ok" | "error", text }

  const soldOut = !(variant.stock > 0);
  const max = Math.max(1, Math.min(variant.stock, MAX_PER_LINE));

  const onAdd = async () => {
    if (status !== "authenticated") {
      const r = guestCart.add({ productId: product._id, variantId: variant._id, quantity }, { stock: variant.stock });
      if (r.error) setMessage({ type: "error", text: r.error });
      else {
        setCount(guestCart.count());
        setMessage({ type: "ok", text: `Đã thêm ${quantity} sản phẩm vào giỏ hàng` });
      }
      return;
    }
    setPending(true);
    setMessage(null);
    try {
      const cart = await addToCart({ productId: product._id, variantId: variant._id, quantity });
      syncFrom(cart);
      setMessage({ type: "ok", text: `Đã thêm ${quantity} sản phẩm vào giỏ hàng` });
    } catch (err) {
      setMessage({ type: "error", text: parseApiError(err).message });
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <QuantityStepper value={quantity} onChange={setQuantity} max={max} disabled={soldOut || pending} />
        <button
          type="button"
          onClick={onAdd}
          disabled={soldOut || pending || status === "loading"}
          className="flex-1 rounded-lg bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50 sm:flex-none"
        >
          {soldOut ? "Hết hàng" : pending ? "Đang thêm..." : "Thêm vào giỏ hàng"}
        </button>
      </div>
      {message && (
        <p
          role={message.type === "error" ? "alert" : "status"}
          className={`text-sm ${message.type === "error" ? "text-red-600" : "text-emerald-700"}`}
        >
          {message.text}
          {message.type === "ok" && (
            <>
              {" · "}
              <Link href="/cart" className="font-medium text-rose-600 underline-offset-2 hover:underline">
                Xem giỏ hàng
              </Link>
            </>
          )}
        </p>
      )}
    </div>
  );
}

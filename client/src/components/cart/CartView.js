"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import CatalogImage from "@/components/ui/CatalogImage";
import QuantityStepper from "./QuantityStepper";
import { getCart, previewCart, removeCartItem, updateCartItem } from "@/services/shop.service";
import { useAuthStore } from "@/store/authStore";
import { useCartStore } from "@/store/cartStore";
import { guestCart, waitForGuestMerge } from "@/lib/guestCart";
import { parseApiError } from "@/lib/api";
import { formatPrice } from "@/lib/format";
import { productUrl } from "@/lib/catalog";

const STATUS_TONE = { insufficient: "text-amber-700", out_of_stock: "text-red-600", unavailable: "text-red-600" };

export function CartSummary({ cart, children }) {
  const missing = cart.freeShippingMin - cart.subtotal;
  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-5">
      <h2 className="font-semibold">Tóm tắt đơn hàng</h2>
      <dl className="mt-4 space-y-2 text-sm">
        <div className="flex justify-between">
          <dt className="text-zinc-600">Tạm tính</dt>
          <dd data-testid="subtotal">{formatPrice(cart.subtotal)}</dd>
        </div>
        {cart.discount > 0 && (
          <div className="flex justify-between text-emerald-700">
            <dt>Giảm giá{cart.couponCode ? ` (${cart.couponCode})` : ""}</dt>
            <dd data-testid="discount">-{formatPrice(cart.discount)}</dd>
          </div>
        )}
        <div className="flex justify-between">
          <dt className="text-zinc-600">Phí giao hàng</dt>
          <dd data-testid="shipping-fee">{cart.shippingFee === 0 ? "Miễn phí" : formatPrice(cart.shippingFee)}</dd>
        </div>
        <div className="flex justify-between border-t border-zinc-200 pt-3 text-base font-semibold">
          <dt>Tổng cộng</dt>
          <dd className="text-rose-700" data-testid="total">
            {formatPrice(cart.total)}
          </dd>
        </div>
      </dl>
      {cart.subtotal > 0 && missing > 0 && (
        <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
          Mua thêm {formatPrice(missing)} để được miễn phí giao hàng
        </p>
      )}
      {children}
    </div>
  );
}

function CartLine({ item, busy, onQuantity, onRemove }) {
  const sellable = item.status === "ok" || item.status === "insufficient";
  return (
    <li className="flex gap-4 py-4" data-testid="cart-line">
      <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-lg border border-zinc-200 bg-zinc-50">
        {item.image && <CatalogImage src={item.image} alt={item.name} fill sizes="80px" className="object-cover" />}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex justify-between gap-3">
          <div className="min-w-0">
            {item.slug ? (
              <Link href={productUrl(item.slug)} className="line-clamp-2 text-sm font-medium hover:text-rose-700">
                {item.name}
              </Link>
            ) : (
              <p className="text-sm font-medium text-zinc-500">{item.name}</p>
            )}
            {item.variantName && <p className="text-xs text-zinc-500">Phân loại: {item.variantName}</p>}
          </div>
          <button
            type="button"
            onClick={onRemove}
            disabled={busy}
            aria-label={`Xóa ${item.name} khỏi giỏ`}
            className="h-fit text-xs text-zinc-500 hover:text-red-600 disabled:opacity-50"
          >
            Xóa
          </button>
        </div>
        {item.message && (
          <p role="alert" className={`text-xs font-medium ${STATUS_TONE[item.status] ?? ""}`}>
            {item.message}
          </p>
        )}
        <div className="mt-auto flex flex-wrap items-end justify-between gap-2">
          {sellable ? (
            <QuantityStepper
              value={item.quantity}
              onChange={(q) => q !== item.quantity && onQuantity(q)}
              max={Math.max(item.quantity, Math.min(item.stock ?? 99, 99))}
              disabled={busy}
              label={`Số lượng ${item.name}`}
            />
          ) : (
            <span className="text-xs text-zinc-500">Số lượng: {item.quantity}</span>
          )}
          {item.price !== undefined && (
            <div className="text-right">
              <p className="text-sm font-semibold text-zinc-900">{formatPrice(item.price * item.quantity)}</p>
              {item.quantity > 1 && <p className="text-xs text-zinc-500">{formatPrice(item.price)} / sản phẩm</p>}
            </div>
          )}
        </div>
      </div>
    </li>
  );
}

// Giỏ hàng cho cả 2 trường hợp:
// - Đã đăng nhập: giỏ của tài khoản (chờ gộp giỏ trình duyệt xong, nếu vừa đăng nhập)
// - Chưa đăng nhập: giỏ ở trình duyệt, giá / tồn kho hỏi server; đặt hàng cần đăng nhập
export default function CartView() {
  const status = useAuthStore((s) => s.status);
  const isGuest = status === "unauthenticated";
  const syncFrom = useCartStore((s) => s.syncFrom);
  const mergeNotes = useCartStore((s) => s.mergeNotes);
  const [cart, setCart] = useState(null);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    if (status === "loading") return undefined;
    let cancelled = false;
    const load = isGuest ? previewCart(guestCart.items()) : waitForGuestMerge().then(() => getCart());
    load
      .then((c) => {
        if (cancelled) return;
        setCart(c);
        syncFrom(c);
      })
      .catch((err) => !cancelled && setError(parseApiError(err).message));
    return () => {
      cancelled = true;
    };
  }, [status, isGuest, syncFrom]);

  // Thông báo gộp giỏ chỉ hiện một lần
  useEffect(() => () => useCartStore.getState().clearMergeNotes(), []);

  // Khách chưa đăng nhập: sửa giỏ ở trình duyệt rồi hỏi lại server giá / tồn kho
  const guestAction = (mutate) => async () => {
    mutate();
    return previewCart(guestCart.items());
  };
  const onQuantity = (item, q) =>
    run(item._id, isGuest ? guestAction(() => guestCart.setQuantity(item.variantId, q)) : () => updateCartItem(item._id, q));
  const onRemove = (item) =>
    run(item._id, isGuest ? guestAction(() => guestCart.remove(item.variantId)) : () => removeCartItem(item._id));

  const run = async (itemId, action) => {
    setBusyId(itemId);
    setError("");
    try {
      const c = await action();
      setCart(c);
      syncFrom(c);
    } catch (err) {
      setError(parseApiError(err).message);
    } finally {
      setBusyId(null);
    }
  };

  if (!cart || status === "loading") {
    return error ? (
      <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
        {error}
      </p>
    ) : (
      <div className="h-64 animate-pulse rounded-xl bg-zinc-100" aria-busy="true" />
    );
  }

  if (!cart.items.length) {
    return (
      <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-12 text-center">
        <p className="font-medium text-zinc-800">Giỏ hàng của bạn đang trống</p>
        <Link href="/products" className="mt-4 inline-block rounded-lg bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-rose-700">
          Tiếp tục mua sắm
        </Link>
      </div>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <section className="rounded-xl border border-zinc-200 bg-white px-5">
        {mergeNotes.length > 0 && (
          <div role="status" className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
            <p className="font-medium">Giỏ hàng trước khi đăng nhập đã được gộp vào tài khoản:</p>
            <ul className="mt-1 list-disc pl-5">
              {mergeNotes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          </div>
        )}
        {error && (
          <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}
        <ul className="divide-y divide-zinc-100">
          {cart.items.map((item) => (
            <CartLine
              key={item._id}
              item={item}
              busy={busyId === item._id}
              onQuantity={(q) => onQuantity(item, q)}
              onRemove={() => onRemove(item)}
            />
          ))}
        </ul>
      </section>

      <aside className="h-fit lg:sticky lg:top-4">
        <CartSummary cart={cart}>
          {!cart.canCheckout && (
            <p className="mt-3 text-xs text-amber-700">
              Một số sản phẩm đã hết hàng hoặc không đủ số lượng. Vui lòng sửa lại trước khi đặt hàng.
            </p>
          )}
          {isGuest && cart.canCheckout ? (
            <>
              <Link
                href="/login?redirect=%2Fcheckout"
                className="mt-4 block rounded-lg bg-rose-600 px-4 py-3 text-center text-sm font-semibold text-white hover:bg-rose-700"
              >
                Đăng nhập để đặt hàng
              </Link>
              <p className="mt-2 text-center text-xs text-zinc-500">Giỏ hàng sẽ được chuyển vào tài khoản sau khi đăng nhập.</p>
            </>
          ) : cart.canCheckout ? (
            <Link
              href="/checkout"
              className="mt-4 block rounded-lg bg-rose-600 px-4 py-3 text-center text-sm font-semibold text-white hover:bg-rose-700"
            >
              Tiến hành đặt hàng
            </Link>
          ) : (
            <button type="button" disabled className="mt-4 w-full cursor-not-allowed rounded-lg bg-rose-600 px-4 py-3 text-sm font-semibold text-white opacity-50">
              Tiến hành đặt hàng
            </button>
          )}
          <Link href="/products" className="mt-3 block text-center text-sm text-rose-600 hover:underline">
            Tiếp tục mua sắm
          </Link>
        </CartSummary>
      </aside>
    </div>
  );
}

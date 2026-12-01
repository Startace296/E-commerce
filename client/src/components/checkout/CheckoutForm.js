"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import AddressFields from "@/components/account/AddressFields";
import CatalogImage from "@/components/ui/CatalogImage";
import FormField from "@/components/ui/FormField";
import { CartSummary } from "@/components/cart/CartView";
import { checkCoupon, getAvailableCoupons, getCart, getPaymentMethods, listAddresses, placeOrder } from "@/services/shop.service";
import { useCartStore } from "@/store/cartStore";
import { waitForGuestMerge } from "@/lib/guestCart";
import { parseApiError } from "@/lib/api";
import { formatPrice } from "@/lib/format";
import { formatAddress, PAYMENT_METHODS } from "@/lib/orders";
import { goToPayment } from "@/lib/redirect";
import { EMPTY_ADDRESS, normalizePhone, trimAddress, validateAddressForm } from "@/lib/validators";

const NEW = "new";
const COD_ONLY = [{ key: "cod", label: PAYMENT_METHODS.cod, enabled: true }];
const expiryFmt = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short" });

// Mã đang chạy (admin bật "Hiện ở trang thanh toán"): bấm Dùng là áp mã, không cần gõ
function AvailableCoupons({ coupons, applied, busy, onUse }) {
  if (!coupons.length) return null;
  return (
    <div className="mt-3">
      <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">Mã có thể dùng</p>
      <ul className="mt-2 flex flex-col gap-2">
        {coupons.map((c) => {
          const isApplied = applied === c.code;
          return (
            <li
              key={c.code}
              data-testid="available-coupon"
              className={`flex items-center justify-between gap-3 rounded-lg border border-dashed px-3 py-2 text-sm ${
                isApplied ? "border-emerald-400 bg-emerald-50" : c.eligible ? "border-rose-300 bg-rose-50/40" : "border-zinc-200 bg-zinc-50 text-zinc-500"
              }`}
            >
              <div className="min-w-0">
                <p className="font-mono font-semibold">{c.code}</p>
                <p className="text-xs">
                  {c.eligible ? `Giảm ${formatPrice(c.discount)}` : c.reason}
                  {c.description ? ` · ${c.description}` : ""}
                </p>
                {c.expiresAt && <p className="text-xs text-zinc-500">HSD {expiryFmt.format(new Date(c.expiresAt))}</p>}
              </div>
              {isApplied ? (
                <span className="shrink-0 text-xs font-medium text-emerald-700">Đang dùng</span>
              ) : (
                <button
                  type="button"
                  disabled={!c.eligible || busy}
                  onClick={() => onUse(c.code)}
                  aria-label={`Dùng mã ${c.code}`}
                  className="shrink-0 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:cursor-not-allowed disabled:bg-zinc-300"
                >
                  Dùng
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// Lỗi server khi gửi địa chỉ mới có dạng "address.phone" -> bỏ tiền tố để hiện đúng ô
function splitServerErrors(fieldErrors = {}) {
  const address = {};
  const other = {};
  for (const [k, v] of Object.entries(fieldErrors)) {
    if (k.startsWith("address.")) address[k.slice(8)] = v;
    else other[k] = v;
  }
  return { address, other };
}

export default function CheckoutForm() {
  const router = useRouter();
  const syncFrom = useCartStore((s) => s.syncFrom);
  const [cart, setCart] = useState(null);
  const [addresses, setAddresses] = useState([]);
  const [choice, setChoice] = useState(NEW);
  const [newAddress, setNewAddress] = useState(EMPTY_ADDRESS);
  const [saveAddress, setSaveAddress] = useState(true);
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState({ address: {}, other: {} });
  const [formError, setFormError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [methods, setMethods] = useState(COD_ONLY);
  const [payment, setPayment] = useState("cod");
  const [couponInput, setCouponInput] = useState("");
  const [coupon, setCoupon] = useState(null); // { code, description, discount }
  const [couponError, setCouponError] = useState("");
  const [checkingCoupon, setCheckingCoupon] = useState(false);
  const [available, setAvailable] = useState([]);

  useEffect(() => {
    let cancelled = false;
    // Vừa đăng nhập từ giỏ của khách: chờ gộp giỏ xong rồi mới tải, tránh thấy "giỏ trống"
    Promise.all([waitForGuestMerge().then(() => getCart()), listAddresses()])
      .then(([c, list]) => {
        if (cancelled) return;
        setCart(c);
        syncFrom(c);
        setAddresses(list);
        // Mặc định chọn địa chỉ mặc định trong sổ (nếu có)
        const preferred = list.find((a) => a.isDefault) || list[0];
        if (preferred) setChoice(preferred._id);
      })
      .catch((err) => !cancelled && setLoadError(parseApiError(err).message));
    // Mã công khai tính theo giỏ: chờ gộp giỏ xong. Lỗi thì bỏ qua (khách vẫn gõ mã được).
    waitForGuestMerge()
      .then(() => getAvailableCoupons())
      .then((list) => !cancelled && setAvailable(list ?? []))
      .catch(() => {});
    // Không tải được danh sách phương thức -> vẫn đặt được COD
    getPaymentMethods()
      .then((list) => !cancelled && setMethods(list.filter((m) => m.enabled)))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [syncFrom]);

  // Áp dụng mã: server tính số tiền giảm theo giỏ hàng hiện tại
  const applyCoupon = async (code = couponInput) => {
    const value = code.trim();
    if (!value) return;
    setCheckingCoupon(true);
    setCouponError("");
    try {
      const { coupon: c, discount } = await checkCoupon(value);
      setCoupon({ code: c.code, description: c.description, discount });
      setCouponInput(c.code);
    } catch (err) {
      setCoupon(null);
      setCouponError(parseApiError(err).message);
    } finally {
      setCheckingCoupon(false);
    }
  };
  const removeCoupon = () => {
    setCoupon(null);
    setCouponInput("");
    setCouponError("");
  };

  const reloadCart = () =>
    getCart()
      .then((c) => {
        setCart(c);
        syncFrom(c);
        // Giỏ đổi -> số tiền giảm có thể đổi theo: kiểm tra lại mã và danh sách mã
        if (coupon) applyCoupon(coupon.code);
        getAvailableCoupons()
          .then((list) => setAvailable(list ?? []))
          .catch(() => {});
      })
      .catch(() => {});

  const onSubmit = async (e) => {
    e.preventDefault();
    setFormError("");
    const usingNew = choice === NEW;
    const addressErrors = usingNew ? validateAddressForm(newAddress) : {};
    setErrors({ address: addressErrors, other: {} });
    if (Object.keys(addressErrors).length) {
      setFormError("Vui lòng kiểm tra lại địa chỉ giao hàng");
      return;
    }

    const body = {
      note: note.trim(),
      paymentMethod: payment,
      ...(coupon && { couponCode: coupon.code }),
      // Tổng tiền khách đang thấy: giá đổi trong lúc chờ thì server từ chối, không âm thầm tính giá khác
      expectedTotal: summary.total,
      ...(usingNew
        ? { address: { ...trimAddress(newAddress), phone: normalizePhone(newAddress.phone) }, saveAddress }
        : { addressId: choice }),
    };

    setSubmitting(true);
    try {
      const { order, payUrl } = await placeOrder(body);
      syncFrom({ count: 0 });
      if (order.paymentMethod === "momo") {
        // Có payUrl: sang trang MoMo. Tạo thanh toán lỗi: về trang đơn để bấm "Thanh toán lại".
        if (payUrl && goToPayment(payUrl)) return;
        router.replace(`/orders/${encodeURIComponent(order.orderNumber)}?payment=failed`);
        return;
      }
      router.replace(`/checkout/success?order=${encodeURIComponent(order.orderNumber)}`);
    } catch (err) {
      const { message, fieldErrors, status } = parseApiError(err);
      setErrors(splitServerErrors(fieldErrors));
      setFormError(message);
      setSubmitting(false);
      // Hết hàng / giá đổi: tải lại giỏ để khách thấy số liệu mới
      if (status === 409 || status === 400) reloadCart();
    }
  };

  if (!cart) {
    return loadError ? (
      <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
        {loadError}
      </p>
    ) : (
      <div className="h-96 animate-pulse rounded-xl bg-zinc-100" aria-busy="true" />
    );
  }

  if (!cart.items.length || !cart.canCheckout) {
    return (
      <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-12 text-center">
        <p className="font-medium text-zinc-800">
          {cart.items.length ? "Giỏ hàng có sản phẩm hết hàng hoặc không đủ số lượng" : "Giỏ hàng của bạn đang trống"}
        </p>
        <Link
          href={cart.items.length ? "/cart" : "/products"}
          className="mt-4 inline-block rounded-lg bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-rose-700"
        >
          {cart.items.length ? "Quay lại giỏ hàng" : "Tiếp tục mua sắm"}
        </Link>
      </div>
    );
  }

  // Tóm tắt có giảm giá (số giảm do server tính khi áp mã; đặt hàng server tính lại lần nữa)
  const discount = coupon ? Math.min(coupon.discount, cart.subtotal) : 0;
  const summary = { ...cart, discount, couponCode: coupon?.code, total: cart.total - discount };
  const isMomo = payment === "momo";

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <div className="flex flex-col gap-6">
        {formError && (
          <div role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
            {formError}
          </div>
        )}

        <section className="rounded-xl border border-zinc-200 bg-white p-5">
          <h2 className="font-semibold">Địa chỉ giao hàng</h2>
          <fieldset className="mt-4 flex flex-col gap-2">
            <legend className="sr-only">Chọn địa chỉ giao hàng</legend>
            {addresses.map((a) => (
              <label
                key={a._id}
                className={`flex cursor-pointer gap-3 rounded-lg border p-3 text-sm ${
                  choice === a._id ? "border-rose-400 bg-rose-50/60" : "border-zinc-200 hover:border-zinc-300"
                }`}
              >
                <input
                  type="radio"
                  name="address-choice"
                  value={a._id}
                  checked={choice === a._id}
                  onChange={() => setChoice(a._id)}
                  className="mt-1 accent-rose-600"
                />
                <span>
                  <span className="font-medium">
                    {a.fullName} · {a.phone}
                  </span>
                  {a.isDefault && <span className="ml-2 rounded bg-zinc-100 px-1.5 py-0.5 text-xs text-zinc-600">Mặc định</span>}
                  <span className="block text-zinc-600">{formatAddress(a)}</span>
                </span>
              </label>
            ))}
            <label
              className={`flex cursor-pointer gap-3 rounded-lg border p-3 text-sm ${
                choice === NEW ? "border-rose-400 bg-rose-50/60" : "border-zinc-200 hover:border-zinc-300"
              }`}
            >
              <input
                type="radio"
                name="address-choice"
                value={NEW}
                checked={choice === NEW}
                onChange={() => setChoice(NEW)}
                className="mt-0.5 accent-rose-600"
              />
              <span className="font-medium">{addresses.length ? "Giao tới địa chỉ khác" : "Nhập địa chỉ giao hàng"}</span>
            </label>
          </fieldset>

          {choice === NEW && (
            <div className="mt-4 flex flex-col gap-4">
              <AddressFields
                idPrefix="checkout"
                value={newAddress}
                errors={errors.address}
                disabled={submitting}
                onChange={(field, v) => {
                  setNewAddress((a) => ({ ...a, [field]: v }));
                  setErrors((er) => ({ ...er, address: { ...er.address, [field]: undefined } }));
                }}
              />
              <label className="flex items-center gap-2 text-sm text-zinc-700">
                <input
                  type="checkbox"
                  checked={saveAddress}
                  onChange={(e) => setSaveAddress(e.target.checked)}
                  className="h-4 w-4 accent-rose-600"
                />
                Lưu địa chỉ này vào sổ địa chỉ
              </label>
            </div>
          )}
          {errors.other.addressId && <p className="mt-2 text-xs text-red-600">{errors.other.addressId}</p>}
        </section>

        <section className="rounded-xl border border-zinc-200 bg-white p-5">
          <FormField
            as="textarea"
            id="note"
            label="Ghi chú cho đơn hàng"
            rows={3}
            maxLength={500}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            error={errors.other.note}
            placeholder="Ví dụ: giao giờ hành chính, gọi trước khi giao"
            hint={`${note.length}/500`}
          />
        </section>

        <section className="rounded-xl border border-zinc-200 bg-white p-5">
          <h2 className="font-semibold">Phương thức thanh toán</h2>
          <fieldset className="mt-3 flex flex-col gap-2">
            <legend className="sr-only">Chọn phương thức thanh toán</legend>
            {methods.map((m) => (
              <label
                key={m.key}
                className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm ${
                  payment === m.key ? "border-rose-400 bg-rose-50/60" : "border-zinc-200 hover:border-zinc-300"
                }`}
              >
                <input
                  type="radio"
                  name="payment"
                  value={m.key}
                  checked={payment === m.key}
                  onChange={() => setPayment(m.key)}
                  className="mt-0.5 accent-rose-600"
                />
                <span>
                  <span className="font-medium">{PAYMENT_METHODS[m.key] ?? m.label}</span>
                  {m.key === "momo" && (
                    <span className="block text-xs text-zinc-500">
                      Thanh toán bằng ví MoMo, QR ngân hàng hoặc thẻ ATM. Đơn được giữ 30 phút để bạn thanh toán.
                    </span>
                  )}
                </span>
              </label>
            ))}
          </fieldset>
          {errors.other.paymentMethod && <p className="mt-2 text-xs text-red-600">{errors.other.paymentMethod}</p>}
        </section>
      </div>

      <aside className="flex h-fit flex-col gap-4 lg:sticky lg:top-4">
        <section className="rounded-xl border border-zinc-200 bg-white p-5">
          <h2 className="font-semibold">Sản phẩm ({cart.count})</h2>
          <ul className="mt-3 flex flex-col gap-3">
            {cart.items.map((item) => (
              <li key={item._id} className="flex gap-3 text-sm">
                <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-md border border-zinc-200 bg-zinc-50">
                  {item.image && <CatalogImage src={item.image} alt="" fill sizes="48px" className="object-cover" />}
                  <span className="absolute -right-1 -top-1 rounded-full bg-zinc-700 px-1.5 text-[10px] text-white">{item.quantity}</span>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-1">{item.name}</p>
                  <p className="text-xs text-zinc-500">{item.variantName}</p>
                </div>
                <p className="shrink-0">{formatPrice(item.lineTotal)}</p>
              </li>
            ))}
          </ul>
        </section>
        <section className="rounded-xl border border-zinc-200 bg-white p-5">
          <h2 className="font-semibold">Mã giảm giá</h2>
          {coupon ? (
            <div className="mt-3 flex items-start justify-between gap-3 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm">
              <div>
                <p className="font-mono font-semibold text-emerald-800" data-testid="applied-coupon">
                  {coupon.code}
                </p>
                <p className="text-xs text-emerald-800">
                  Giảm {formatPrice(discount)}
                  {coupon.description ? ` · ${coupon.description}` : ""}
                </p>
              </div>
              <button type="button" onClick={removeCoupon} className="text-xs font-medium text-zinc-600 hover:text-red-700">
                Bỏ mã
              </button>
            </div>
          ) : (
            <div className="mt-3 flex gap-2">
              <label htmlFor="coupon" className="sr-only">
                Mã giảm giá
              </label>
              <input
                id="coupon"
                value={couponInput}
                onChange={(e) => {
                  setCouponInput(e.target.value.toUpperCase());
                  setCouponError("");
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    applyCoupon();
                  }
                }}
                placeholder="Nhập mã"
                maxLength={30}
                autoComplete="off"
                aria-invalid={Boolean(couponError)}
                aria-describedby={couponError ? "coupon-error" : undefined}
                className="min-w-0 flex-1 rounded-lg border border-zinc-300 px-3 py-2 font-mono text-sm uppercase"
              />
              <button
                type="button"
                onClick={() => applyCoupon()}
                disabled={checkingCoupon || !couponInput.trim()}
                className="rounded-lg border border-zinc-300 px-3 py-2 text-sm font-medium hover:bg-zinc-50 disabled:opacity-50"
              >
                {checkingCoupon ? "Đang kiểm tra..." : "Áp dụng"}
              </button>
            </div>
          )}
          {(couponError || errors.other.couponCode) && (
            <p id="coupon-error" className="mt-2 text-xs text-red-600">
              {couponError || errors.other.couponCode}
            </p>
          )}
          <AvailableCoupons coupons={available} applied={coupon?.code} busy={checkingCoupon} onUse={(code) => applyCoupon(code)} />
        </section>
        <CartSummary cart={summary}>
          <button
            type="submit"
            disabled={submitting}
            className="mt-4 w-full rounded-lg bg-rose-600 px-4 py-3 text-sm font-semibold text-white hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting
              ? isMomo
                ? "Đang chuyển sang MoMo..."
                : "Đang đặt hàng..."
              : `${isMomo ? "Thanh toán với MoMo" : "Đặt hàng"} · ${formatPrice(summary.total)}`}
          </button>
          <Link href="/cart" className="mt-3 block text-center text-sm text-rose-600 hover:underline">
            Quay lại giỏ hàng
          </Link>
        </CartSummary>
      </aside>
    </form>
  );
}

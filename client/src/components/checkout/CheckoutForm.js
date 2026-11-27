"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import AddressFields from "@/components/account/AddressFields";
import CatalogImage from "@/components/ui/CatalogImage";
import FormField from "@/components/ui/FormField";
import { CartSummary } from "@/components/cart/CartView";
import { getCart, listAddresses, placeOrder } from "@/services/shop.service";
import { useCartStore } from "@/store/cartStore";
import { waitForGuestMerge } from "@/lib/guestCart";
import { parseApiError } from "@/lib/api";
import { formatPrice } from "@/lib/format";
import { formatAddress, PAYMENT_METHODS } from "@/lib/orders";
import { EMPTY_ADDRESS, normalizePhone, trimAddress, validateAddressForm } from "@/lib/validators";

const NEW = "new";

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
    return () => {
      cancelled = true;
    };
  }, [syncFrom]);

  const reloadCart = () =>
    getCart()
      .then((c) => {
        setCart(c);
        syncFrom(c);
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
      paymentMethod: "cod",
      // Tổng tiền khách đang thấy: giá đổi trong lúc chờ thì server từ chối, không âm thầm tính giá khác
      expectedTotal: cart.total,
      ...(usingNew
        ? { address: { ...trimAddress(newAddress), phone: normalizePhone(newAddress.phone) }, saveAddress }
        : { addressId: choice }),
    };

    setSubmitting(true);
    try {
      const order = await placeOrder(body);
      syncFrom({ count: 0 });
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
          <label className="mt-3 flex items-center gap-3 rounded-lg border border-rose-400 bg-rose-50/60 p-3 text-sm">
            <input type="radio" name="payment" value="cod" checked readOnly className="accent-rose-600" />
            {PAYMENT_METHODS.cod}
          </label>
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
        <CartSummary cart={cart}>
          <button
            type="submit"
            disabled={submitting}
            className="mt-4 w-full rounded-lg bg-rose-600 px-4 py-3 text-sm font-semibold text-white hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? "Đang đặt hàng..." : `Đặt hàng · ${formatPrice(cart.total)}`}
          </button>
          <Link href="/cart" className="mt-3 block text-center text-sm text-rose-600 hover:underline">
            Quay lại giỏ hàng
          </Link>
        </CartSummary>
      </aside>
    </form>
  );
}

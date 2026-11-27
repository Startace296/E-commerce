"use client";

import { useEffect, useState } from "react";
import AddressFields from "./AddressFields";
import { addAddress, deleteAddress, listAddresses, setDefaultAddress, updateAddress } from "@/services/shop.service";
import { parseApiError } from "@/lib/api";
import { formatAddress } from "@/lib/orders";
import { EMPTY_ADDRESS, normalizePhone, trimAddress, validateAddressForm } from "@/lib/validators";

export const MAX_ADDRESSES = 10;

// Sổ địa chỉ: thêm, sửa, xóa, đặt mặc định. Địa chỉ mặc định được chọn sẵn ở trang thanh toán.
export default function AddressBook() {
  const [addresses, setAddresses] = useState(null);
  const [editing, setEditing] = useState(null); // null | "new" | addressId
  const [form, setForm] = useState(EMPTY_ADDRESS);
  const [makeDefault, setMakeDefault] = useState(false);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    listAddresses()
      .then((list) => !cancelled && setAddresses(list))
      .catch((err) => !cancelled && setError(parseApiError(err).message));
    return () => {
      cancelled = true;
    };
  }, []);

  const open = (address) => {
    setEditing(address ? address._id : "new");
    setForm(address ? { ...EMPTY_ADDRESS, ...address } : EMPTY_ADDRESS);
    setMakeDefault(address ? address.isDefault : false);
    setErrors({});
    setError("");
  };

  const run = async (action) => {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (err) {
      const { message, fieldErrors } = parseApiError(err);
      setErrors(fieldErrors);
      setError(message);
    } finally {
      setBusy(false);
    }
  };

  const onSave = (e) => {
    e.preventDefault();
    const clientErrors = validateAddressForm(form);
    setErrors(clientErrors);
    if (Object.keys(clientErrors).length) return;
    const body = { ...trimAddress(form), phone: normalizePhone(form.phone), isDefault: makeDefault };
    run(async () => {
      const res = editing === "new" ? await addAddress(body) : await updateAddress(editing, body);
      setAddresses(res.addresses);
      setEditing(null);
    });
  };

  const onDelete = (a) => {
    if (!window.confirm(`Xóa địa chỉ của ${a.fullName}?`)) return;
    run(async () => setAddresses(await deleteAddress(a._id)));
  };

  if (!addresses) {
    return error ? (
      <p role="alert" className="mt-3 text-sm text-red-600">
        {error}
      </p>
    ) : (
      <div className="mt-3 h-24 animate-pulse rounded-lg bg-zinc-100" aria-busy="true" />
    );
  }

  return (
    <div className="mt-4 flex flex-col gap-3">
      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      {addresses.length === 0 && editing === null && <p className="text-sm text-zinc-500">Chưa có địa chỉ nào.</p>}

      <ul className="flex flex-col gap-2">
        {addresses.map((a) => (
          <li key={a._id} className="rounded-lg border border-zinc-200 p-3 text-sm" data-testid="address-item">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-medium">
                  {a.fullName} · {a.phone}
                  {a.isDefault && <span className="ml-2 rounded bg-rose-100 px-1.5 py-0.5 text-xs text-rose-700">Mặc định</span>}
                </p>
                <p className="text-zinc-600">{formatAddress(a)}</p>
              </div>
              <div className="flex gap-3 text-xs">
                {!a.isDefault && (
                  <button type="button" disabled={busy} onClick={() => run(async () => setAddresses(await setDefaultAddress(a._id)))} className="text-zinc-600 hover:text-rose-600">
                    Đặt làm mặc định
                  </button>
                )}
                <button type="button" disabled={busy} onClick={() => open(a)} className="text-zinc-600 hover:text-rose-600" aria-label={`Sửa địa chỉ của ${a.fullName}`}>
                  Sửa
                </button>
                <button type="button" disabled={busy} onClick={() => onDelete(a)} className="text-red-600 hover:underline" aria-label={`Xóa địa chỉ của ${a.fullName}`}>
                  Xóa
                </button>
              </div>
            </div>
          </li>
        ))}
      </ul>

      {editing !== null ? (
        <form onSubmit={onSave} noValidate className="flex flex-col gap-4 rounded-lg border border-rose-200 bg-rose-50/40 p-4">
          <h3 className="text-sm font-semibold">{editing === "new" ? "Thêm địa chỉ mới" : "Sửa địa chỉ"}</h3>
          <AddressFields
            idPrefix="book"
            value={form}
            errors={errors}
            disabled={busy}
            onChange={(field, v) => {
              setForm((f) => ({ ...f, [field]: v }));
              setErrors((er) => ({ ...er, [field]: undefined }));
            }}
          />
          <label className="flex items-center gap-2 text-sm text-zinc-700">
            <input type="checkbox" checked={makeDefault} onChange={(e) => setMakeDefault(e.target.checked)} className="h-4 w-4 accent-rose-600" />
            Đặt làm địa chỉ mặc định
          </label>
          <div className="flex gap-2">
            <button type="submit" disabled={busy} className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60">
              {busy ? "Đang lưu..." : "Lưu địa chỉ"}
            </button>
            <button type="button" disabled={busy} onClick={() => setEditing(null)} className="rounded-lg px-4 py-2 text-sm text-zinc-600 hover:bg-zinc-100">
              Hủy
            </button>
          </div>
        </form>
      ) : (
        addresses.length < MAX_ADDRESSES && (
          <button type="button" onClick={() => open(null)} className="self-start rounded-lg border border-dashed border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 hover:border-rose-300 hover:text-rose-700">
            + Thêm địa chỉ mới
          </button>
        )
      )}
      {addresses.length >= MAX_ADDRESSES && editing === null && (
        <p className="text-xs text-zinc-500">Sổ địa chỉ đã đủ {MAX_ADDRESSES} địa chỉ.</p>
      )}
    </div>
  );
}

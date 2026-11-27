"use client";

import FormField from "@/components/ui/FormField";

const FIELDS = [
  { key: "fullName", label: "Họ tên người nhận", autoComplete: "name" },
  { key: "phone", label: "Số điện thoại", autoComplete: "tel", inputMode: "tel", placeholder: "0912 345 678" },
  { key: "province", label: "Tỉnh / thành phố", autoComplete: "address-level1" },
  { key: "district", label: "Quận / huyện", autoComplete: "address-level2" },
  { key: "ward", label: "Phường / xã", autoComplete: "address-level3" },
  { key: "street", label: "Số nhà, tên đường", autoComplete: "street-address", wide: true },
];

/**
 * Các ô nhập địa chỉ giao hàng, dùng chung cho trang thanh toán và sổ địa chỉ.
 * idPrefix: tránh trùng id khi một trang có 2 form địa chỉ.
 * errors: theo key field (fullName, phone...). onChange(field, value).
 */
export default function AddressFields({ value, errors = {}, onChange, idPrefix = "address", disabled = false }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {FIELDS.map((f) => (
        <FormField
          key={f.key}
          id={`${idPrefix}-${f.key}`}
          name={f.key}
          label={`${f.label} *`}
          value={value[f.key] ?? ""}
          onChange={(e) => onChange(f.key, e.target.value)}
          error={errors[f.key]}
          autoComplete={f.autoComplete}
          inputMode={f.inputMode}
          placeholder={f.placeholder}
          disabled={disabled}
          className={f.wide ? "sm:col-span-2" : ""}
        />
      ))}
    </div>
  );
}

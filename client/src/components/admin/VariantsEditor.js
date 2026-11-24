"use client";

let nextKey = 0;

// Dòng biến thể trống. key chỉ dùng cho React, không gửi lên server.
export function emptyVariant() {
  return { key: `new-${++nextKey}`, name: "", sku: "", price: "", compareAtPrice: "", stock: "" };
}

// Biến thể từ API -> dòng của form (số thành chuỗi để sửa trong input)
export function variantToRow(v) {
  return {
    key: v._id,
    _id: v._id,
    name: v.name ?? "",
    sku: v.sku ?? "",
    price: v.price ?? "",
    compareAtPrice: v.compareAtPrice ?? "",
    stock: v.stock ?? "",
  };
}

// Dòng của form -> body gửi server. Giữ _id để server không đổi _id biến thể cũ.
export function rowToVariant({ key, ...row }) {
  const out = {
    name: row.name.trim(),
    sku: String(row.sku).trim(),
    price: String(row.price).trim(),
    compareAtPrice: String(row.compareAtPrice).trim() || null,
    stock: String(row.stock).trim() || 0,
  };
  if (row._id) out._id = row._id;
  return out;
}

const COLUMNS = [
  { field: "name", label: "Dung tích / tên", placeholder: "50ml", required: true },
  { field: "price", label: "Giá bán (₫)", placeholder: "250000", required: true, numeric: true },
  { field: "compareAtPrice", label: "Giá gốc (₫)", placeholder: "Không giảm", numeric: true },
  { field: "stock", label: "Tồn kho", placeholder: "0", numeric: true },
  { field: "sku", label: "SKU", placeholder: "Tự sinh" },
];

// Bảng biến thể: mỗi dòng là 1 lựa chọn mua được (thường là dung tích) với giá, tồn kho riêng.
// errors dùng key dạng server: "variants.0.price".
export default function VariantsEditor({ rows, onChange, errors = {}, onClearErrors }) {
  const update = (index, field, value) => {
    onChange(rows.map((r, i) => (i === index ? { ...r, [field]: value } : r)));
    onClearErrors?.([`variants.${index}.${field}`, "variants"]);
  };

  // Xóa 1 dòng làm lệch chỉ số -> bỏ hết lỗi biến thể cũ, lần Lưu sau sẽ kiểm tra lại
  const remove = (index) => {
    onChange(rows.filter((_, i) => i !== index));
    onClearErrors?.(Object.keys(errors).filter((k) => k.startsWith("variants")));
  };

  const add = () => onChange([...rows, emptyVariant()]);

  return (
    <fieldset>
      <legend className="text-sm font-medium text-zinc-700">Biến thể (dung tích, giá, tồn kho)</legend>
      {errors.variants && (
        <p role="alert" className="mt-1 text-xs text-red-600">
          {errors.variants}
        </p>
      )}

      <div className="mt-2 overflow-x-auto rounded-lg border border-zinc-200">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="bg-zinc-50 text-left text-xs text-zinc-500">
            <tr>
              {COLUMNS.map((c) => (
                <th key={c.field} className="px-2 py-2 font-medium">
                  {c.label}
                  {c.required && <span className="text-red-500"> *</span>}
                </th>
              ))}
              <th className="w-10" />
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={row.key} className="border-t border-zinc-100 align-top" data-testid="variant-row">
                {COLUMNS.map((c) => {
                  const err = errors[`variants.${i}.${c.field}`];
                  return (
                    <td key={c.field} className="px-2 py-2">
                      <input
                        aria-label={`${c.label} - biến thể ${i + 1}`}
                        value={row[c.field]}
                        placeholder={c.placeholder}
                        inputMode={c.numeric ? "numeric" : undefined}
                        onChange={(e) => update(i, c.field, e.target.value)}
                        aria-invalid={Boolean(err)}
                        className={`w-full rounded-md border px-2 py-1.5 outline-none focus:ring-2 ${
                          err ? "border-red-400 focus:ring-red-200" : "border-zinc-300 focus:ring-rose-100"
                        }`}
                      />
                      {err && <p className="mt-1 text-xs text-red-600">{err}</p>}
                    </td>
                  );
                })}
                <td className="px-1 py-2">
                  <button
                    type="button"
                    onClick={() => remove(i)}
                    disabled={rows.length === 1}
                    aria-label={`Xóa biến thể ${i + 1}`}
                    title={rows.length === 1 ? "Sản phẩm cần ít nhất 1 biến thể" : "Xóa biến thể"}
                    className="rounded px-2 py-1 text-zinc-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-30"
                  >
                    ✕
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <button
        type="button"
        onClick={add}
        className="mt-2 rounded-lg border border-dashed border-zinc-300 px-3 py-1.5 text-sm text-zinc-700 hover:border-rose-400 hover:text-rose-600"
      >
        + Thêm biến thể
      </button>
    </fieldset>
  );
}

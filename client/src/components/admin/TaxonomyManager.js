"use client";

import { useEffect, useState } from "react";
import FormField from "@/components/ui/FormField";
import ImageUploader from "./ImageUploader";
import { parseApiError } from "@/lib/api";
import * as catalog from "@/services/catalog.service";

// Danh mục và thương hiệu có cùng dạng (tên, mô tả; thương hiệu thêm logo)
// nên dùng chung 1 màn hình quản lý.
const CONFIG = {
  category: {
    title: "Danh mục",
    noun: "danh mục",
    list: catalog.adminListCategories,
    create: catalog.createCategory,
    update: catalog.updateCategory,
    remove: catalog.deleteCategory,
  },
  brand: {
    title: "Thương hiệu",
    noun: "thương hiệu",
    list: catalog.adminListBrands,
    create: catalog.createBrand,
    update: catalog.updateBrand,
    remove: catalog.deleteBrand,
    hasLogo: true,
  },
};

const empty = { name: "", description: "", logo: null };

export default function TaxonomyManager({ kind }) {
  const cfg = CONFIG[kind];
  const [items, setItems] = useState(null);
  const [editing, setEditing] = useState(null); // null = đang thêm mới, object = đang sửa
  const [values, setValues] = useState(empty);
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState({ type: "", text: "" });
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    cfg
      .list()
      .then((list) => !cancelled && setItems(list))
      .catch((err) => !cancelled && setMessage({ type: "error", text: parseApiError(err).message }));
    return () => {
      cancelled = true;
    };
  }, [cfg, reloadKey]);

  const reload = () => setReloadKey((k) => k + 1);

  const reset = () => {
    setEditing(null);
    setValues(empty);
    setErrors({});
  };

  const startEdit = (item) => {
    setEditing(item);
    setValues({ name: item.name, description: item.description || "", logo: item.logo || null });
    setErrors({});
    setMessage({ type: "", text: "" });
  };

  const onChange = (e) => {
    const { name, value } = e.target;
    setValues((v) => ({ ...v, [name]: value }));
    setErrors((er) => ({ ...er, [name]: undefined }));
  };

  // ImageUploader làm việc với mảng ảnh; logo là 1 ảnh -> chuyển đổi qua lại
  const logoList = values.logo ? [values.logo] : [];
  const setLogoList = (updater) =>
    setValues((v) => {
      const next = typeof updater === "function" ? updater(v.logo ? [v.logo] : []) : updater;
      return { ...v, logo: next[0] ?? null };
    });

  const onSubmit = async (e) => {
    e.preventDefault();
    if (!values.name.trim()) {
      setErrors({ name: `Vui lòng nhập tên ${cfg.noun}` });
      return;
    }
    setSubmitting(true);
    setMessage({ type: "", text: "" });
    const body = { name: values.name.trim(), description: values.description.trim() };
    if (cfg.hasLogo) body.logo = values.logo;
    try {
      if (editing) await cfg.update(editing._id, body);
      else await cfg.create(body);
      setMessage({ type: "success", text: editing ? `Đã cập nhật ${cfg.noun}` : `Đã thêm ${cfg.noun}` });
      reset();
      reload();
    } catch (err) {
      const { message: text, fieldErrors } = parseApiError(err);
      setErrors(fieldErrors);
      if (!Object.keys(fieldErrors).length) setMessage({ type: "error", text });
    } finally {
      setSubmitting(false);
    }
  };

  const onDelete = async (item) => {
    if (!window.confirm(`Xóa ${cfg.noun} "${item.name}"?`)) return;
    setMessage({ type: "", text: "" });
    try {
      await cfg.remove(item._id);
      if (editing?._id === item._id) reset();
      setMessage({ type: "success", text: `Đã xóa ${cfg.noun} "${item.name}"` });
      reload();
    } catch (err) {
      setMessage({ type: "error", text: parseApiError(err).message });
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <div className="order-2 lg:order-1">
        {message.text && (
          <p
            role={message.type === "error" ? "alert" : "status"}
            className={`mb-3 rounded-lg px-3 py-2 text-sm ${
              message.type === "error" ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-700"
            }`}
          >
            {message.text}
          </p>
        )}
        <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
          <table className="w-full text-sm">
            <thead className="bg-zinc-50 text-left text-xs text-zinc-500">
              <tr>
                <th className="px-3 py-2 font-medium">Tên</th>
                <th className="px-3 py-2 font-medium">Slug</th>
                <th className="px-3 py-2 font-medium">Sản phẩm</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {!items && (
                <tr>
                  <td colSpan={4} className="px-3 py-6 text-center text-zinc-500">
                    Đang tải...
                  </td>
                </tr>
              )}
              {items?.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-3 py-6 text-center text-zinc-500">
                    Chưa có {cfg.noun} nào
                  </td>
                </tr>
              )}
              {items?.map((item) => (
                <tr key={item._id} className={`border-t border-zinc-100 ${editing?._id === item._id ? "bg-rose-50/50" : ""}`}>
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-2">
                      {item.logo && (
                        // eslint-disable-next-line @next/next/no-img-element -- logo nhỏ
                        <img src={item.logo.url} alt="" className="h-7 w-7 rounded object-cover" />
                      )}
                      <span className="font-medium text-zinc-900">{item.name}</span>
                    </div>
                  </td>
                  <td className="px-3 py-2 text-zinc-500">{item.slug}</td>
                  <td className="px-3 py-2">{item.productCount}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right">
                    <button type="button" onClick={() => startEdit(item)} className="rounded px-2 py-1 text-zinc-700 hover:bg-zinc-100">
                      Sửa
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(item)}
                      disabled={item.productCount > 0}
                      title={item.productCount > 0 ? `Còn ${item.productCount} sản phẩm, không xóa được` : undefined}
                      className="rounded px-2 py-1 text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:text-zinc-300 disabled:hover:bg-transparent"
                    >
                      Xóa
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <form onSubmit={onSubmit} noValidate className="order-1 flex h-fit flex-col gap-4 rounded-xl border border-zinc-200 bg-white p-5 lg:order-2">
        <h2 className="text-sm font-semibold text-zinc-900">
          {editing ? `Sửa ${cfg.noun}: ${editing.name}` : `Thêm ${cfg.noun}`}
        </h2>
        <FormField id="name" label="Tên *" value={values.name} onChange={onChange} error={errors.name} />
        <FormField as="textarea" id="description" label="Mô tả" rows={3} value={values.description} onChange={onChange} error={errors.description} />
        {cfg.hasLogo && (
          <div>
            <ImageUploader label="Logo" max={1} value={logoList} onChange={setLogoList} onBusyChange={setUploading} />
            {errors.logo && <p className="mt-1 text-xs text-red-600">{errors.logo}</p>}
          </div>
        )}
        <div className="flex gap-2">
          <button
            type="submit"
            disabled={submitting || uploading}
            className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
          >
            {submitting ? "Đang lưu..." : editing ? "Lưu" : "Thêm"}
          </button>
          {editing && (
            <button type="button" onClick={reset} className="rounded-lg px-3 py-2 text-sm text-zinc-600 hover:bg-zinc-100">
              Hủy
            </button>
          )}
        </div>
      </form>
    </div>
  );
}

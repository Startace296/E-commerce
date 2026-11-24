"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import FormField from "@/components/ui/FormField";
import ImageUploader from "./ImageUploader";
import VariantsEditor, { emptyVariant, rowToVariant, variantToRow } from "./VariantsEditor";
import { adminListBrands, adminListCategories, createProduct, updateProduct } from "@/services/catalog.service";
import { parseApiError } from "@/lib/api";
import { validateProductForm } from "@/lib/validators";

const refId = (ref) => (ref && typeof ref === "object" ? ref._id : ref) || "";

function initialValues(product) {
  return {
    name: product?.name ?? "",
    slug: product?.slug ?? "",
    description: product?.description ?? "",
    category: refId(product?.category),
    brand: refId(product?.brand),
    isActive: product?.isActive ?? true,
  };
}

// Form thêm (product = null) / sửa sản phẩm: thông tin chung, nhiều ảnh, nhiều biến thể.
export default function ProductForm({ product = null }) {
  const router = useRouter();
  const isEdit = Boolean(product);

  const [values, setValues] = useState(() => initialValues(product));
  const [images, setImages] = useState(() => product?.images ?? []);
  const [variants, setVariants] = useState(() =>
    product?.variants?.length ? product.variants.map(variantToRow) : [emptyVariant()]
  );
  const [options, setOptions] = useState({ categories: [], brands: [], loaded: false });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([adminListCategories(), adminListBrands()])
      .then(([categories, brands]) => !cancelled && setOptions({ categories, brands, loaded: true }))
      .catch((err) => !cancelled && setFormError(parseApiError(err).message));
    return () => {
      cancelled = true;
    };
  }, []);

  const clearErrors = useCallback(
    (keys) => setErrors((er) => Object.fromEntries(Object.entries(er).filter(([k]) => !keys.includes(k)))),
    []
  );

  const onChange = (e) => {
    const { name, value, type, checked } = e.target;
    setValues((v) => ({ ...v, [name]: type === "checkbox" ? checked : value }));
    clearErrors([name]);
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    setFormError("");
    if (uploading) {
      setFormError("Đang tải ảnh lên, vui lòng chờ xong rồi lưu");
      return;
    }
    const clientErrors = validateProductForm({ ...values, variants });
    setErrors(clientErrors);
    if (Object.keys(clientErrors).length) {
      setFormError("Vui lòng kiểm tra lại các ô được đánh dấu");
      return;
    }

    const body = {
      ...values,
      name: values.name.trim(),
      slug: values.slug.trim(),
      description: values.description.trim(),
      images,
      variants: variants.map(rowToVariant),
    };

    setSubmitting(true);
    try {
      if (isEdit) await updateProduct(product._id, body);
      else await createProduct(body);
      router.push("/admin/products");
      router.refresh();
    } catch (err) {
      const { message, fieldErrors } = parseApiError(err);
      setErrors(fieldErrors);
      setFormError(message);
      setSubmitting(false);
    }
  };

  const imageErrors = Object.entries(errors).filter(([k]) => k === "images" || k.startsWith("images."));

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6">
      {formError && (
        <div role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {formError}
        </div>
      )}

      <section className="grid gap-4 rounded-xl border border-zinc-200 bg-white p-5 md:grid-cols-2">
        <FormField id="name" label="Tên sản phẩm *" value={values.name} onChange={onChange} error={errors.name} className="md:col-span-2" />
        <FormField as="select" id="category" label="Danh mục *" value={values.category} onChange={onChange} error={errors.category} disabled={!options.loaded}>
          <option value="">{options.loaded ? "— Chọn danh mục —" : "Đang tải..."}</option>
          {options.categories.map((c) => (
            <option key={c._id} value={c._id}>
              {c.name}
            </option>
          ))}
        </FormField>
        <FormField as="select" id="brand" label="Thương hiệu *" value={values.brand} onChange={onChange} error={errors.brand} disabled={!options.loaded}>
          <option value="">{options.loaded ? "— Chọn thương hiệu —" : "Đang tải..."}</option>
          {options.brands.map((b) => (
            <option key={b._id} value={b._id}>
              {b.name}
            </option>
          ))}
        </FormField>
        <FormField
          as="textarea"
          id="description"
          label="Mô tả"
          rows={5}
          value={values.description}
          onChange={onChange}
          error={errors.description}
          className="md:col-span-2"
        />
        <FormField
          id="slug"
          label="Đường dẫn (slug)"
          value={values.slug}
          onChange={onChange}
          error={errors.slug}
          placeholder="Để trống để tự sinh từ tên"
          hint={isEdit ? "Đổi slug sẽ làm link cũ của sản phẩm không còn dùng được" : undefined}
        />
        <label className="flex items-center gap-2 self-end pb-2 text-sm text-zinc-700">
          <input type="checkbox" name="isActive" checked={values.isActive} onChange={onChange} className="h-4 w-4 accent-rose-600" />
          Đang bán (hiện trên cửa hàng)
        </label>
      </section>

      <section className="rounded-xl border border-zinc-200 bg-white p-5">
        <ImageUploader value={images} onChange={setImages} onBusyChange={setUploading} />
        {imageErrors.map(([k, msg]) => (
          <p key={k} className="mt-1 text-xs text-red-600">
            {msg}
          </p>
        ))}
      </section>

      <section className="rounded-xl border border-zinc-200 bg-white p-5">
        <VariantsEditor rows={variants} onChange={setVariants} errors={errors} onClearErrors={clearErrors} />
      </section>

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={submitting || uploading}
          className="rounded-lg bg-rose-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? "Đang lưu..." : uploading ? "Đang tải ảnh..." : isEdit ? "Lưu thay đổi" : "Thêm sản phẩm"}
        </button>
        <Link href="/admin/products" className="text-sm text-zinc-600 hover:text-zinc-900">
          Hủy
        </Link>
      </div>
    </form>
  );
}

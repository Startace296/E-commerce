"use client";

import { useState } from "react";
import FormField from "@/components/ui/FormField";
import { useAuthStore } from "@/store/authStore";
import { updateProfile } from "@/services/shop.service";
import { parseApiError } from "@/lib/api";
import { normalizePhone, validateProfileForm } from "@/lib/validators";

// Sửa họ tên, số điện thoại. Email chỉ hiển thị (đổi email cần xác minh, chưa hỗ trợ).
export default function ProfileForm({ user }) {
  const setUser = useAuthStore((s) => s.setUser);
  const [values, setValues] = useState({ name: user.name ?? "", phone: user.phone ?? "" });
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState(null);
  const [saving, setSaving] = useState(false);

  const onChange = (e) => {
    const { name, value } = e.target;
    setValues((v) => ({ ...v, [name]: value }));
    setErrors((er) => ({ ...er, [name]: undefined }));
    setMessage(null);
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    const clientErrors = validateProfileForm(values);
    setErrors(clientErrors);
    if (Object.keys(clientErrors).length) return;
    setSaving(true);
    setMessage(null);
    try {
      const updated = await updateProfile({
        name: values.name.trim(),
        phone: values.phone.trim() ? normalizePhone(values.phone) : "",
      });
      setUser(updated);
      setValues({ name: updated.name, phone: updated.phone ?? "" });
      setMessage({ type: "ok", text: "Đã lưu thông tin" });
    } catch (err) {
      const { message, fieldErrors } = parseApiError(err);
      setErrors(fieldErrors);
      setMessage({ type: "error", text: message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={onSubmit} noValidate className="mt-4 grid gap-4 sm:grid-cols-2">
      <FormField id="name" label="Họ tên" value={values.name} onChange={onChange} error={errors.name} autoComplete="name" />
      <FormField
        id="phone"
        label="Số điện thoại"
        value={values.phone}
        onChange={onChange}
        error={errors.phone}
        inputMode="tel"
        autoComplete="tel"
        placeholder="0912 345 678"
      />
      <FormField id="email" label="Email" value={user.email} disabled hint="Email dùng để đăng nhập, không đổi được" className="sm:col-span-2" />
      <div className="flex items-center gap-3 sm:col-span-2">
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
        >
          {saving ? "Đang lưu..." : "Lưu thông tin"}
        </button>
        {message && (
          <p role={message.type === "error" ? "alert" : "status"} className={`text-sm ${message.type === "error" ? "text-red-600" : "text-emerald-700"}`}>
            {message.text}
          </p>
        )}
      </div>
    </form>
  );
}

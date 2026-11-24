"use client";

import { useState } from "react";
import FormField from "@/components/ui/FormField";
import { useAuthStore } from "@/store/authStore";
import { changePassword } from "@/services/auth.service";
import { parseApiError } from "@/lib/api";
import { validateChangePassword } from "@/lib/validators";

const initial = { currentPassword: "", newPassword: "", confirmPassword: "" };

export default function ChangePasswordForm() {
  const setUser = useAuthStore((s) => s.setUser);
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [success, setSuccess] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const onChange = (e) => {
    const { name, value } = e.target;
    setValues((v) => ({ ...v, [name]: value }));
    setErrors((er) => ({ ...er, [name]: undefined }));
    setSuccess("");
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    setFormError("");
    setSuccess("");
    const clientErrors = validateChangePassword(values);
    setErrors(clientErrors);
    if (Object.keys(clientErrors).length) return;

    setSubmitting(true);
    try {
      const user = await changePassword({
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      });
      setUser(user);
      setValues(initial);
      setSuccess("Đổi mật khẩu thành công. Các thiết bị khác đã bị đăng xuất.");
    } catch (err) {
      const { message, fieldErrors } = parseApiError(err);
      setErrors(fieldErrors);
      // Lỗi đã hiện dưới ô nhập thì không lặp lại ở khung trên
      if (!Object.keys(fieldErrors).length || err.response?.status === 429) setFormError(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={onSubmit} noValidate className="mt-4 flex flex-col gap-4">
      {formError && (
        <div role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {formError}
        </div>
      )}
      {success && (
        <div role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          {success}
        </div>
      )}
      <FormField
        id="currentPassword"
        label="Mật khẩu hiện tại"
        type="password"
        autoComplete="current-password"
        value={values.currentPassword}
        onChange={onChange}
        error={errors.currentPassword}
      />
      <FormField
        id="newPassword"
        label="Mật khẩu mới"
        type="password"
        autoComplete="new-password"
        value={values.newPassword}
        onChange={onChange}
        error={errors.newPassword}
      />
      <FormField
        id="confirmPassword"
        label="Nhập lại mật khẩu mới"
        type="password"
        autoComplete="new-password"
        value={values.confirmPassword}
        onChange={onChange}
        error={errors.confirmPassword}
      />
      <button
        type="submit"
        disabled={submitting}
        className="self-start rounded-lg bg-zinc-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {submitting ? "Đang lưu..." : "Đổi mật khẩu"}
      </button>
    </form>
  );
}

"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import FormField from "@/components/ui/FormField";
import { useAuthStore } from "@/store/authStore";
import { resetPassword } from "@/services/auth.service";
import { parseApiError } from "@/lib/api";
import { validateResetPassword } from "@/lib/validators";

const initial = { password: "", confirmPassword: "" };

export default function ResetPasswordForm() {
  const token = useSearchParams().get("token") ?? "";
  // key: mở link khác thì form bắt đầu lại từ đầu (Next.js giữ state của trang đã ẩn)
  return <Form key={token} token={token} />;
}

function Form({ token }) {
  const clearUser = useAuthStore((s) => s.clearUser);
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(token ? "" : "Đường link không hợp lệ");
  const [success, setSuccess] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const onChange = (e) => {
    const { name, value } = e.target;
    setValues((v) => ({ ...v, [name]: value }));
    setErrors((er) => ({ ...er, [name]: undefined }));
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    setFormError("");
    const clientErrors = validateResetPassword(values);
    setErrors(clientErrors);
    if (Object.keys(clientErrors).length) return;

    setSubmitting(true);
    try {
      const message = await resetPassword({ token, password: values.password });
      setValues(initial);
      clearUser(); // mọi phiên đã bị thu hồi, kể cả phiên của trình duyệt này
      setSuccess(message);
    } catch (err) {
      const { message, fieldErrors } = parseApiError(err);
      setErrors(fieldErrors);
      setFormError(fieldErrors.token ?? message);
    } finally {
      setSubmitting(false);
    }
  };

  if (success) {
    return (
      <div className="flex flex-col gap-4">
        <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          {success}
        </p>
        <Link href="/login" className="rounded-lg bg-rose-600 px-4 py-2.5 text-center text-sm font-semibold text-white hover:bg-rose-700">
          Đăng nhập
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      {formError && (
        <div role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {formError}
        </div>
      )}
      <FormField
        id="password"
        label="Mật khẩu mới"
        type="password"
        autoComplete="new-password"
        value={values.password}
        onChange={onChange}
        error={errors.password}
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
        disabled={submitting || !token}
        className="mt-2 rounded-lg bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {submitting ? "Đang lưu..." : "Đặt lại mật khẩu"}
      </button>
      <Link href="/forgot-password" className="text-center text-sm font-medium text-rose-600 hover:underline">
        Gửi lại link mới
      </Link>
    </form>
  );
}

"use client";

import { useState } from "react";
import Link from "next/link";
import FormField from "@/components/ui/FormField";
import { forgotPassword } from "@/services/auth.service";
import { parseApiError } from "@/lib/api";
import { validateEmail } from "@/lib/validators";

export default function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");
  const [success, setSuccess] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async (e) => {
    e.preventDefault();
    setFormError("");
    setSuccess("");
    const invalid = validateEmail(email);
    setError(invalid ?? "");
    if (invalid) return;

    setSubmitting(true);
    try {
      setSuccess(await forgotPassword(email.trim()));
    } catch (err) {
      const { message, fieldErrors } = parseApiError(err);
      setError(fieldErrors.email ?? "");
      setFormError(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      {formError && (
        <div role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {formError}
        </div>
      )}
      {success && (
        <div role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          {success} Link có hạn 30 phút. Không thấy email? Hãy xem cả thư rác.
        </div>
      )}
      <FormField
        id="email"
        label="Email"
        type="email"
        autoComplete="email"
        value={email}
        onChange={(e) => {
          setEmail(e.target.value);
          setError("");
        }}
        error={error}
      />
      <button
        type="submit"
        disabled={submitting}
        className="mt-2 rounded-lg bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {submitting ? "Đang gửi..." : success ? "Gửi lại link" : "Gửi link đặt lại mật khẩu"}
      </button>
      <Link href="/login" className="text-center text-sm font-medium text-rose-600 hover:underline">
        Quay lại đăng nhập
      </Link>
    </form>
  );
}

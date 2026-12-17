"use client";

import { useState } from "react";
import FormField from "@/components/ui/FormField";
import { useAuthStore } from "@/store/authStore";
import { resendVerification } from "@/services/auth.service";
import { parseApiError } from "@/lib/api";
import { validateEmail } from "@/lib/validators";

// Nhắc xác thực email (trang tài khoản, thanh toán): gửi lại link, hoặc sửa email nhập sai.
// emailVerified không có giá trị = tài khoản cũ, không cần xác thực.
export default function VerifyEmailNotice({ className = "" }) {
  const user = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);
  const [editing, setEditing] = useState(false);
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [sending, setSending] = useState(false);

  if (user?.emailVerified !== false) return null;

  const send = async (newEmail) => {
    setError("");
    setSuccess("");
    setSending(true);
    try {
      const { message, user: updated } = await resendVerification(newEmail);
      setUser(updated);
      setSuccess(message);
      setEditing(false);
    } catch (err) {
      setError(parseApiError(err).message);
    } finally {
      setSending(false);
    }
  };

  const onSubmit = (e) => {
    e.preventDefault();
    const invalid = validateEmail(email);
    if (invalid) setError(invalid);
    else send(email.trim());
  };

  return (
    <section aria-label="Xác thực email" className={`rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm ${className}`}>
      <p className="font-semibold text-amber-900">Email chưa được xác thực</p>
      <p className="mt-1 text-amber-900">
        Hãy bấm link chúng tôi đã gửi tới <b className="break-all">{user.email}</b> để đặt hàng và nhận thông tin đơn. Không thấy email thì xem cả thư rác.
      </p>
      {success && (
        <p role="status" className="mt-2 text-emerald-700">
          {success}
        </p>
      )}
      {error && !editing && (
        <p role="alert" className="mt-2 text-red-700">
          {error}
        </p>
      )}
      {editing ? (
        <form onSubmit={onSubmit} noValidate className="mt-3 flex flex-col gap-3">
          <FormField
            id="verify-new-email"
            label="Email đúng của bạn"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setError("");
            }}
            error={error}
          />
          <div className="flex gap-3">
            <button type="submit" disabled={sending} className="rounded-lg bg-rose-600 px-3 py-1.5 font-semibold text-white hover:bg-rose-700 disabled:opacity-60">
              {sending ? "Đang gửi..." : "Lưu và gửi link"}
            </button>
            <button type="button" onClick={() => { setEditing(false); setError(""); }} className="text-zinc-600 hover:underline">
              Hủy
            </button>
          </div>
        </form>
      ) : (
        <div className="mt-3 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => send()}
            disabled={sending}
            className="rounded-lg border border-amber-400 bg-white px-3 py-1.5 font-medium text-amber-900 hover:bg-amber-100 disabled:opacity-60"
          >
            {sending ? "Đang gửi..." : "Gửi lại email"}
          </button>
          <button
            type="button"
            onClick={() => { setEmail(user.email); setEditing(true); setError(""); setSuccess(""); }}
            className="font-medium text-rose-600 hover:underline"
          >
            Sai email?
          </button>
        </div>
      )}
    </section>
  );
}

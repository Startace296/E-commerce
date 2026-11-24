"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import FormField from "@/components/ui/FormField";
import { useAuthStore } from "@/store/authStore";
import { register } from "@/services/auth.service";
import { parseApiError } from "@/lib/api";
import { safeRedirect } from "@/lib/redirect";
import { validateRegister } from "@/lib/validators";

const initial = { name: "", email: "", password: "", confirmPassword: "" };

export default function RegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectTo = safeRedirect(searchParams.get("redirect"));

  const status = useAuthStore((s) => s.status);
  const setUser = useAuthStore((s) => s.setUser);

  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (status === "authenticated") router.replace(redirectTo);
  }, [status, redirectTo, router]);

  const onChange = (e) => {
    const { name, value } = e.target;
    setValues((v) => ({ ...v, [name]: value }));
    setErrors((er) => ({ ...er, [name]: undefined }));
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    setFormError("");
    const clientErrors = validateRegister(values);
    setErrors(clientErrors);
    if (Object.keys(clientErrors).length) return;

    setSubmitting(true);
    try {
      const user = await register({
        name: values.name.trim(),
        email: values.email.trim(),
        password: values.password,
      });
      // Reset form ngay khi thành công. Next.js (cacheComponents) GIỮ trang này ở dạng ẩn
      // kèm state khi chuyển trang; nếu không reset, lần sau quay lại (vd. sau khi đăng xuất)
      // sẽ thấy form cũ: nút kẹt ở trạng thái đang gửi, mật khẩu cũ vẫn nằm trong ô.
      // Trong lúc chờ chuyển trang, nút vẫn khóa nhờ status === "authenticated".
      setValues(initial);
      setSubmitting(false);
      // Đăng ký xong đăng nhập luôn
      setUser(user); // effect ở trên sẽ chuyển trang
    } catch (err) {
      const { message, fieldErrors } = parseApiError(err);
      setErrors(fieldErrors);
      setFormError(message);
      setSubmitting(false);
    }
  };

  // Đang gửi, hoặc đã đăng nhập và đang chờ chuyển trang
  const busy = submitting || status === "authenticated";

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      {formError && (
        <div role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {formError}
        </div>
      )}
      <FormField
        id="name"
        label="Họ tên"
        autoComplete="name"
        value={values.name}
        onChange={onChange}
        error={errors.name}
      />
      <FormField
        id="email"
        label="Email"
        type="email"
        autoComplete="email"
        value={values.email}
        onChange={onChange}
        error={errors.email}
      />
      <FormField
        id="password"
        label="Mật khẩu"
        type="password"
        autoComplete="new-password"
        value={values.password}
        onChange={onChange}
        error={errors.password}
      />
      <FormField
        id="confirmPassword"
        label="Nhập lại mật khẩu"
        type="password"
        autoComplete="new-password"
        value={values.confirmPassword}
        onChange={onChange}
        error={errors.confirmPassword}
      />
      <button
        type="submit"
        disabled={busy}
        className="mt-2 rounded-lg bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {busy ? "Đang tạo tài khoản..." : "Đăng ký"}
      </button>
      <p className="text-center text-sm text-zinc-600">
        Đã có tài khoản?{" "}
        <Link
          href={redirectTo === "/" ? "/login" : `/login?redirect=${encodeURIComponent(redirectTo)}`}
          className="font-medium text-rose-600 hover:underline"
        >
          Đăng nhập
        </Link>
      </p>
    </form>
  );
}

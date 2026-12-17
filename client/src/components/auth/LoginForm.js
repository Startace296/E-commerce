"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import FormField from "@/components/ui/FormField";
import { useAuthStore } from "@/store/authStore";
import { login } from "@/services/auth.service";
import { parseApiError } from "@/lib/api";
import { afterLoginPath, safeRedirect } from "@/lib/redirect";
import { validateLogin } from "@/lib/validators";

const initial = { email: "", password: "" };

export default function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectParam = searchParams.get("redirect");
  const redirectTo = safeRedirect(redirectParam);

  const status = useAuthStore((s) => s.status);
  const role = useAuthStore((s) => s.user?.role);
  const setUser = useAuthStore((s) => s.setUser);

  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Đã đăng nhập (sẵn từ trước hoặc vừa đăng nhập xong) -> rời trang login.
  // Không có ?redirect= thì admin vào thẳng /admin, user thường về trang chủ.
  useEffect(() => {
    if (status === "authenticated") router.replace(afterLoginPath(redirectParam, role));
  }, [status, role, redirectParam, router]);

  const onChange = (e) => {
    const { name, value } = e.target;
    setValues((v) => ({ ...v, [name]: value }));
    setErrors((er) => ({ ...er, [name]: undefined }));
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    setFormError("");
    const clientErrors = validateLogin(values);
    setErrors(clientErrors);
    if (Object.keys(clientErrors).length) return;

    setSubmitting(true);
    try {
      const user = await login({ email: values.email.trim(), password: values.password });
      // Reset form ngay khi thành công. Next.js (cacheComponents) GIỮ trang này ở dạng ẩn
      // kèm state khi chuyển trang; nếu không reset, lần sau quay lại (vd. sau khi đăng xuất)
      // sẽ thấy form cũ: nút kẹt ở trạng thái đang gửi, mật khẩu cũ vẫn nằm trong ô.
      // Trong lúc chờ chuyển trang, nút vẫn khóa nhờ status === "authenticated".
      setValues(initial);
      setSubmitting(false);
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
        autoComplete="current-password"
        value={values.password}
        onChange={onChange}
        error={errors.password}
      />
      <Link href="/forgot-password" className="self-end text-sm text-rose-600 hover:underline">
        Quên mật khẩu?
      </Link>
      <button
        type="submit"
        disabled={busy}
        className="mt-2 rounded-lg bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {busy ? "Đang đăng nhập..." : "Đăng nhập"}
      </button>
      <p className="text-center text-sm text-zinc-600">
        Chưa có tài khoản?{" "}
        <Link
          href={redirectTo === "/" ? "/register" : `/register?redirect=${encodeURIComponent(redirectTo)}`}
          className="font-medium text-rose-600 hover:underline"
        >
          Đăng ký
        </Link>
      </p>
    </form>
  );
}

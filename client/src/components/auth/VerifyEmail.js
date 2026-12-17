"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useAuthStore } from "@/store/authStore";
import { getMe, verifyEmail } from "@/services/auth.service";
import { parseApiError } from "@/lib/api";

export default function VerifyEmail() {
  const token = useSearchParams().get("token") ?? "";
  return <Confirm key={token} token={token} />;
}

// Phải bấm nút chứ không tự xác thực khi mở trang: nhiều hộp thư tự mở link để quét virus,
// sẽ dùng mất link (hoặc xác thực thay cho người không hề đăng ký).
function Confirm({ token }) {
  const status = useAuthStore((s) => s.status);
  const [state, setState] = useState(token ? "idle" : "error"); // idle | sending | done | error
  const [error, setError] = useState(token ? "" : "Đường link không hợp lệ");

  const onConfirm = async () => {
    setState("sending");
    setError("");
    try {
      await verifyEmail(token);
    } catch (err) {
      const { message, fieldErrors } = parseApiError(err);
      setError(fieldErrors.token ?? message);
      setState("error");
      return;
    }
    setState("done");
    // Đang đăng nhập ở trình duyệt này: cập nhật để ẩn lời nhắc xác thực
    if (useAuthStore.getState().status === "authenticated") {
      getMe()
        .then((user) => useAuthStore.getState().setUser(user))
        .catch(() => {});
    }
  };

  if (state === "done") {
    return (
      <div className="flex flex-col gap-4">
        <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          Email đã được xác thực. Bạn có thể đặt hàng ngay.
        </p>
        <Link href="/products" className="rounded-lg bg-rose-600 px-4 py-2.5 text-center text-sm font-semibold text-white hover:bg-rose-700">
          Mua sắm ngay
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {error ? (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      ) : (
        <p className="text-sm text-zinc-600">Bấm nút dưới đây để xác nhận đây là email của bạn.</p>
      )}
      {token && (
        <button
          type="button"
          onClick={onConfirm}
          disabled={state === "sending"}
          className="rounded-lg bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {state === "sending" ? "Đang xác thực..." : state === "error" ? "Thử lại" : "Xác thực email"}
        </button>
      )}
      {state === "error" && (
        <Link
          href={status === "authenticated" ? "/profile" : "/login?redirect=%2Fprofile"}
          className="text-center text-sm font-medium text-rose-600 hover:underline"
        >
          Vào trang tài khoản để nhận link mới
        </Link>
      )}
    </div>
  );
}

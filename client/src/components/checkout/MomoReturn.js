"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { confirmMomoReturn } from "@/services/shop.service";
import { parseApiError } from "@/lib/api";

/**
 * MoMo chuyển khách về /checkout/momo-return?partnerCode=...&resultCode=...&signature=...
 * Gửi nguyên các tham số cho server kiểm tra chữ ký rồi mới báo kết quả: không tin resultCode trên URL
 * (ai cũng sửa được URL).
 */
export default function MomoReturn() {
  const params = useSearchParams();
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const sent = useRef(false);

  useEffect(() => {
    if (sent.current) return; // StrictMode chạy effect 2 lần ở dev: chỉ gửi 1 lần
    sent.current = true;
    confirmMomoReturn(Object.fromEntries(params.entries()))
      .then(setResult)
      .catch((err) => setError(parseApiError(err).message));
  }, [params]);

  if (error) {
    return (
      <Card tone="error" title="Không xác nhận được kết quả thanh toán">
        <p>{error}</p>
        <p className="mt-1">Nếu bạn đã bị trừ tiền, vui lòng kiểm tra trang đơn hàng hoặc liên hệ cửa hàng.</p>
        <Link href="/orders" className="mt-5 inline-block rounded-lg bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-rose-700">
          Đơn hàng của tôi
        </Link>
      </Card>
    );
  }

  if (!result) {
    return (
      <div role="status" className="rounded-2xl border border-zinc-200 bg-white p-10 text-center text-sm text-zinc-600">
        Đang xác nhận thanh toán với MoMo...
      </div>
    );
  }

  const orderHref = `/orders/${encodeURIComponent(result.orderNumber)}`;
  if (result.paid && result.paymentStatus === "paid") {
    return (
      <Card tone="success" title="Thanh toán thành công!">
        <p>
          Đơn hàng <span className="font-mono font-semibold">{result.orderNumber}</span> đã được thanh toán qua MoMo. Cửa hàng sẽ xác nhận và giao hàng sớm.
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          <Link href={orderHref} className="rounded-lg bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-rose-700">
            Xem đơn hàng
          </Link>
          <Link href="/products" className="rounded-lg border border-zinc-300 px-5 py-2.5 text-sm font-medium hover:bg-zinc-50">
            Tiếp tục mua sắm
          </Link>
        </div>
      </Card>
    );
  }

  return (
    <Card tone="error" title={result.orderStatus === "cancelled" ? "Đơn hàng đã bị hủy" : "Chưa thanh toán được"}>
      <p>{result.message}</p>
      {result.orderStatus === "pending" && (
        <p className="mt-1">Đơn hàng vẫn được giữ trong thời hạn thanh toán. Bạn có thể thanh toán lại ở trang đơn hàng.</p>
      )}
      <Link href={orderHref} className="mt-5 inline-block rounded-lg bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-rose-700">
        {result.orderStatus === "pending" ? "Đến trang đơn hàng để thanh toán lại" : "Xem đơn hàng"}
      </Link>
    </Card>
  );
}

function Card({ tone, title, children }) {
  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-8 text-center">
      <div
        className={`mx-auto flex h-14 w-14 items-center justify-center rounded-full text-2xl ${
          tone === "success" ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700"
        }`}
        aria-hidden
      >
        {tone === "success" ? "✓" : "!"}
      </div>
      <h1 className="mt-4 text-2xl font-semibold tracking-tight" role={tone === "error" ? "alert" : undefined}>
        {title}
      </h1>
      <div className="mt-2 text-sm text-zinc-600">{children}</div>
    </div>
  );
}

"use client";

import { useEffect } from "react";
import { reportBoundaryError } from "@/lib/monitoring";

// Lỗi khi tải dữ liệu sản phẩm (API sập, mất kết nối...): cho khách thử lại thay vì trang trắng
// retry() (Next 16): tải lại dữ liệu rồi render lại; reset() chỉ render lại, không tải lại
export default function ProductsError({ error, retry }) {
  useEffect(() => {
    reportBoundaryError(error);
  }, [error]);

  return (
    <main className="mx-auto flex max-w-md flex-1 flex-col items-center gap-3 py-16 text-center">
      <h1 className="text-xl font-semibold">Không tải được sản phẩm</h1>
      <p className="text-sm text-zinc-500">Có lỗi khi kết nối máy chủ. Vui lòng thử lại sau ít phút.</p>
      <button
        type="button"
        onClick={() => retry()}
        className="mt-2 rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700"
      >
        Thử lại
      </button>
    </main>
  );
}

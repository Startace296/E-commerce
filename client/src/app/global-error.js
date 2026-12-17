"use client";

import { useEffect } from "react";
import { reportBoundaryError } from "@/lib/monitoring";

// Lỗi không trang nào xử lý được. Trang này thay cả layout gốc nên không có globals.css: tự đặt style.
export default function GlobalError({ error, retry }) {
  useEffect(() => {
    reportBoundaryError(error);
  }, [error]);

  return (
    <html lang="vi">
      <body style={{ margin: 0, fontFamily: "system-ui, sans-serif", background: "#fff", color: "#18181b" }}>
        <title>Có lỗi xảy ra | Cosmetics Shop</title>
        <main style={{ maxWidth: 420, margin: "0 auto", padding: "96px 16px", textAlign: "center" }}>
          <h1 style={{ fontSize: 22 }}>Trang đang gặp lỗi</h1>
          <p style={{ color: "#71717a" }}>Bạn vui lòng thử lại. Nếu vẫn lỗi, hãy quay lại sau ít phút.</p>
          <button
            type="button"
            onClick={() => retry()}
            style={{ marginTop: 12, padding: "10px 18px", border: 0, borderRadius: 8, background: "#e11d48", color: "#fff", fontWeight: 600, cursor: "pointer" }}
          >
            Thử lại
          </button>
        </main>
      </body>
    </html>
  );
}

"use client";

import { useEffect } from "react";
import { useAuthStore } from "@/store/authStore";
import { getMe } from "@/services/auth.service";
import { clearLegacyAuthStorage } from "@/lib/legacyStorage";

// Đặt 1 lần trong root layout. Khi mở trang, hỏi server "tôi là ai?" qua /auth/me
// (cookie httpOnly tự gửi kèm). Có user -> authenticated, không -> unauthenticated.
export default function AuthInitializer() {
  useEffect(() => {
    // Dọn token cũ trong localStorage do bản trước khi dùng cookie để lại
    clearLegacyAuthStorage();

    let cancelled = false;

    getMe()
      .then((user) => {
        if (!cancelled) useAuthStore.getState().setUser(user);
      })
      .catch(() => {
        // 401 (chưa đăng nhập) hoặc lỗi mạng: coi như chưa đăng nhập.
        // Trang được bảo vệ vẫn an toàn vì API luôn kiểm tra cookie.
        if (!cancelled) useAuthStore.getState().clearUser();
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return null;
}

"use client";

import { useEffect } from "react";
import { useAuthStore } from "@/store/authStore";
import { useCartStore } from "@/store/cartStore";
import { getCart } from "@/services/shop.service";
import { guestCart, mergeGuestCartOnce } from "@/lib/guestCart";

// Đặt 1 lần trong root layout, giữ badge giỏ hàng đúng:
// - Chưa đăng nhập: đếm giỏ ở trình duyệt
// - Vừa đăng nhập: gộp giỏ ở trình duyệt vào giỏ tài khoản (một lần), rồi lấy số lượng
// Các thao tác giỏ hàng sau đó tự cập nhật badge (useCartStore.syncFrom / setCount).
export default function CartSync() {
  const status = useAuthStore((s) => s.status);
  const userId = useAuthStore((s) => s.user?._id);

  useEffect(() => {
    if (status === "loading") return undefined;
    if (status === "unauthenticated") {
      useCartStore.getState().setCount(guestCart.count());
      return undefined;
    }
    let cancelled = false;
    (mergeGuestCartOnce() ?? getCart())
      .then((cart) => !cancelled && useCartStore.getState().syncFrom(cart))
      .catch(() => {}); // lỗi mạng: giữ badge hiện tại, trang giỏ hàng sẽ tải lại
    return () => {
      cancelled = true;
    };
  }, [status, userId]);

  return null;
}

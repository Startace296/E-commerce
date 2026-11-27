"use client";

import { useEffect } from "react";
import { useAuthStore } from "@/store/authStore";
import { useCartStore } from "@/store/cartStore";
import { getCart } from "@/services/shop.service";

// Đặt 1 lần trong root layout: đăng nhập xong thì lấy số lượng giỏ hàng cho badge,
// đăng xuất thì về 0. Các thao tác giỏ hàng sau đó tự cập nhật badge (useCartStore.syncFrom).
export default function CartSync() {
  const status = useAuthStore((s) => s.status);
  const userId = useAuthStore((s) => s.user?._id);

  useEffect(() => {
    if (status !== "authenticated") {
      if (status === "unauthenticated") useCartStore.getState().reset();
      return;
    }
    let cancelled = false;
    getCart()
      .then((cart) => !cancelled && useCartStore.getState().syncFrom(cart))
      .catch(() => {}); // lỗi mạng: giữ badge hiện tại, trang giỏ hàng sẽ tải lại
    return () => {
      cancelled = true;
    };
  }, [status, userId]);

  return null;
}

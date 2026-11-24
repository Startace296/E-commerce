import { create } from "zustand";

// Token nằm trong cookie httpOnly do server đặt; JavaScript không đọc được và
// store KHÔNG lưu token. Store chỉ giữ thông tin user để hiển thị giao diện.
//
// status:
//  - "loading":         chưa biết (đang gọi /auth/me lúc mở trang)
//  - "authenticated":   đã đăng nhập, có user
//  - "unauthenticated": chưa đăng nhập / phiên hết hạn
export const useAuthStore = create()((set) => ({
  user: null,
  status: "loading",

  setUser: (user) => set({ user, status: "authenticated" }),
  clearUser: () => set({ user: null, status: "unauthenticated" }),
}));

export const selectIsAuthenticated = (s) => s.status === "authenticated";
export const selectIsAdmin = (s) => s.user?.role === "admin";

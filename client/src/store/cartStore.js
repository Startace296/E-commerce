import { create } from "zustand";

// Chỉ giữ SỐ LƯỢNG để hiện badge trên header. Nội dung giỏ luôn lấy từ server (giá, tồn kho mới nhất).
// count = tổng số lượng các món (2 hộp A + 1 hộp B = 3).
export const useCartStore = create()((set) => ({
  count: 0,
  setCount: (count) => set({ count: Math.max(0, Number(count) || 0) }),
  // Mọi API giỏ hàng trả về cả giỏ: cập nhật badge theo kết quả
  syncFrom: (cart) => set({ count: cart?.count ?? 0 }),
  reset: () => set({ count: 0 }),
  // Thông báo khi gộp giỏ ở trình duyệt vào tài khoản (vd. "X chỉ còn 2 sản phẩm"), hiện ở trang giỏ
  mergeNotes: [],
  setMergeNotes: (notes) => set({ mergeNotes: notes ?? [] }),
  clearMergeNotes: () => set({ mergeNotes: [] }),
}));

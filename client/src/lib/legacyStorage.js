// Bản đầu tiên của Giai đoạn 1 (trước khi chuyển sang cookie httpOnly) lưu token + user
// trong localStorage dưới key "auth" (zustand persist). Code hiện tại không đọc/ghi key này
// nữa, nhưng trình duyệt đã từng chạy bản cũ vẫn còn giữ nó, kèm một access token có thể
// chưa hết hạn (thời đó token sống 7 ngày). Xóa đi khi mở app.
export const LEGACY_STORAGE_KEYS = ["auth"];

export function clearLegacyAuthStorage() {
  try {
    for (const key of LEGACY_STORAGE_KEYS) localStorage.removeItem(key);
  } catch {
    // Trình duyệt chặn storage (chế độ riêng tư nghiêm ngặt...): không có gì để xóa
  }
}

// "Kem Chống Nắng La Roche-Posay 50ml" -> "kem-chong-nang-la-roche-posay-50ml"
// NFD tách dấu khỏi chữ cái; đ/Đ không tách được nên đổi tay.
export function slugify(text = '') {
  return String(text)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

// Thoát ký tự đặc biệt để dùng chuỗi người dùng nhập trong RegExp (tìm kiếm)
export function escapeRegex(text = '') {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

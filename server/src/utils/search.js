import { escapeRegex } from './slugify.js';

// "Nguyễn Thị Hòa" -> "nguyen thi hoa": bỏ dấu, đ -> d, chữ thường (tìm không cần gõ dấu)
export function normalizeText(text = '') {
  return String(text)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

const digitsOf = (text = '') => String(text).replace(/\D/g, '');

/**
 * Từ khóa tìm kiếm của 1 người dùng, lưu sẵn trong DB và đánh index.
 * Tìm = so khớp TIỀN TỐ từng từ khóa (regex có ^) nên MongoDB dùng được index,
 * thay vì regex "chứa" phải quét cả collection khi số người dùng lớn.
 *  - từng chữ trong tên (đã bỏ dấu): "nguyen", "thi", "hoa"
 *  - email đầy đủ (tìm theo đầu email: "hoa.ng") và tên miền ("example.com")
 *  - SĐT chỉ còn chữ số; +84 / 84 thì thêm bản 0xxx
 */
export function userSearchKeywords({ name = '', email = '', phone = '' } = {}) {
  const words = normalizeText(name).split(/[^a-z0-9]+/);
  const mail = String(email).trim().toLowerCase();
  const domain = mail.includes('@') ? mail.split('@')[1] : '';
  const digits = digitsOf(phone);
  const local = digits.startsWith('84') && digits.length >= 11 ? `0${digits.slice(2)}` : '';
  return [...new Set([...words, mail, domain, digits, local].filter(Boolean))];
}

const MAX_TERMS = 5;

/**
 * Chuỗi admin gõ -> danh sách regex tiền tố, người dùng phải khớp TẤT CẢ ($all).
 *  - "0912 345 678", "0912.345" -> một số liền "0912345678" (tìm SĐT)
 *  - "Thị Hòa" -> [/^thi/, /^hoa/]
 *  - "hoa.nguyen@" -> [/^hoa\.nguyen@/] (từ có @ hoặc . giữ nguyên để khớp email / tên miền)
 */
export function searchTerms(q = '') {
  const text = String(q).trim();
  if (!text) return [];
  const compact = text.replace(/[\s.\-()]/g, '').replace(/^\+/, '');
  if (/^\d{3,}$/.test(compact)) {
    // SĐT trong nước luôn bắt đầu bằng 0, nên "84..." / "+84..." là số quốc tế -> đổi về 0...
    return [new RegExp(`^${compact.startsWith('84') ? `0${compact.slice(2)}` : compact}`)];
  }
  const terms = normalizeText(text)
    .split(/\s+/)
    .flatMap((w) => (/[@.]/.test(w) ? [w] : w.split(/[^a-z0-9]+/)))
    .filter(Boolean);
  return [...new Set(terms)].slice(0, MAX_TERMS).map((t) => new RegExp(`^${escapeRegex(t)}`));
}

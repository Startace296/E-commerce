// Kiểm tra phía client cho phản hồi nhanh; server vẫn kiểm tra lại (nguồn sự thật).
const EMAIL_RE = /^\S+@\S+\.\S+$/;

export function validateLogin({ email, password }) {
  const errors = {};
  if (!email.trim()) errors.email = "Vui lòng nhập email";
  else if (!EMAIL_RE.test(email.trim())) errors.email = "Email không hợp lệ";
  if (!password) errors.password = "Vui lòng nhập mật khẩu";
  return errors;
}

export function validateEmail(email) {
  if (!email.trim()) return "Vui lòng nhập email";
  return EMAIL_RE.test(email.trim()) ? null : "Email không hợp lệ";
}

export function validateResetPassword({ password, confirmPassword }) {
  const errors = {};
  if (!password) errors.password = "Vui lòng nhập mật khẩu mới";
  else if (password.length < 6) errors.password = "Mật khẩu tối thiểu 6 ký tự";
  if (confirmPassword !== password) errors.confirmPassword = "Mật khẩu nhập lại không khớp";
  return errors;
}

export function validateRegister({ name, email, password, confirmPassword }) {
  const errors = validateLogin({ email, password });
  if (!name.trim()) errors.name = "Vui lòng nhập họ tên";
  else if (name.trim().length > 50) errors.name = "Họ tên tối đa 50 ký tự";
  if (password && password.length < 6) errors.password = "Mật khẩu tối thiểu 6 ký tự";
  if (confirmPassword !== password) errors.confirmPassword = "Mật khẩu nhập lại không khớp";
  return errors;
}

export function validateChangePassword({ currentPassword, newPassword, confirmPassword }) {
  const errors = {};
  if (!currentPassword) errors.currentPassword = "Vui lòng nhập mật khẩu hiện tại";
  if (!newPassword) errors.newPassword = "Vui lòng nhập mật khẩu mới";
  else if (newPassword.length < 6) errors.newPassword = "Mật khẩu tối thiểu 6 ký tự";
  else if (newPassword === currentPassword) errors.newPassword = "Mật khẩu mới phải khác mật khẩu hiện tại";
  if (confirmPassword !== newPassword) errors.confirmPassword = "Mật khẩu nhập lại không khớp";
  return errors;
}

export const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"];

// Trả lỗi cho 1 file trước khi upload, null nếu hợp lệ
export function checkImageFile(file) {
  if (!IMAGE_TYPES.includes(file.type)) return `${file.name}: chỉ nhận JPG, PNG, WEBP, AVIF`;
  if (file.size > MAX_IMAGE_SIZE) return `${file.name}: ảnh tối đa 5MB`;
  return null;
}

const isBlank = (v) => v === undefined || v === null || String(v).trim() === "";
const isNonNegInt = (v) => /^\d+$/.test(String(v).trim());

// Lỗi trả về cùng dạng key với server ("variants.0.price") để form hiển thị chung một cách
export function validateProductForm({ name, category, brand, variants }) {
  const errors = {};
  if (!name.trim()) errors.name = "Vui lòng nhập tên sản phẩm";
  if (!category) errors.category = "Vui lòng chọn danh mục";
  if (!brand) errors.brand = "Vui lòng chọn thương hiệu";
  if (!variants.length) errors.variants = "Cần ít nhất 1 biến thể";

  const names = new Set();
  variants.forEach((v, i) => {
    const key = (f) => `variants.${i}.${f}`;
    const n = v.name.trim().toLowerCase();
    if (!n) errors[key("name")] = "Nhập tên biến thể (vd. 50ml)";
    else if (names.has(n)) errors[key("name")] = "Tên biến thể bị trùng";
    names.add(n);

    if (isBlank(v.price)) errors[key("price")] = "Nhập giá";
    else if (!isNonNegInt(v.price)) errors[key("price")] = "Giá phải là số nguyên ≥ 0";

    if (!isBlank(v.compareAtPrice)) {
      if (!isNonNegInt(v.compareAtPrice)) errors[key("compareAtPrice")] = "Giá gốc phải là số nguyên";
      else if (!errors[key("price")] && Number(v.compareAtPrice) <= Number(v.price)) {
        errors[key("compareAtPrice")] = "Giá gốc phải lớn hơn giá bán";
      }
    }
    if (!isBlank(v.stock) && !isNonNegInt(v.stock)) errors[key("stock")] = "Tồn kho phải là số nguyên ≥ 0";
  });
  return errors;
}

// Di động Việt Nam: 10 số, đầu 03/05/07/08/09; chấp nhận khoảng trắng, dấu chấm, gạch nối, +84
export function normalizePhone(raw) {
  const compact = String(raw ?? "").trim().replace(/[\s.-]/g, "").replace(/^\+84/, "0");
  return /^0[35789]\d{8}$/.test(compact) ? compact : null;
}
const PHONE_ERROR = "Số điện thoại không hợp lệ (10 số, vd. 0912345678)";

export const EMPTY_ADDRESS = { fullName: "", phone: "", province: "", district: "", ward: "", street: "" };
const ADDRESS_RULES = {
  fullName: ["họ tên người nhận", 50],
  province: ["tỉnh / thành phố", 100],
  district: ["quận / huyện", 100],
  ward: ["phường / xã", 100],
  street: ["số nhà, tên đường", 200],
};

export function validateAddressForm(values) {
  const errors = {};
  for (const [field, [label, max]] of Object.entries(ADDRESS_RULES)) {
    const v = (values[field] ?? "").trim();
    if (!v) errors[field] = `Vui lòng nhập ${label}`;
    else if (v.length > max) errors[field] = `Tối đa ${max} ký tự`;
  }
  if (!(values.phone ?? "").trim()) errors.phone = "Vui lòng nhập số điện thoại";
  else if (!normalizePhone(values.phone)) errors.phone = PHONE_ERROR;
  return errors;
}

export function validateProfileForm({ name, phone }) {
  const errors = {};
  if (!name.trim()) errors.name = "Vui lòng nhập họ tên";
  else if (name.trim().length > 50) errors.name = "Họ tên tối đa 50 ký tự";
  if (phone.trim() && !normalizePhone(phone)) errors.phone = PHONE_ERROR;
  return errors;
}

/** Bỏ khoảng trắng thừa trước khi gửi */
export const trimAddress = (a) => Object.fromEntries(Object.keys(EMPTY_ADDRESS).map((k) => [k, (a[k] ?? "").trim()]));

// Kiểm tra phía client cho phản hồi nhanh; server vẫn kiểm tra lại (nguồn sự thật).
const EMAIL_RE = /^\S+@\S+\.\S+$/;

export function validateLogin({ email, password }) {
  const errors = {};
  if (!email.trim()) errors.email = "Vui lòng nhập email";
  else if (!EMAIL_RE.test(email.trim())) errors.email = "Email không hợp lệ";
  if (!password) errors.password = "Vui lòng nhập mật khẩu";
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

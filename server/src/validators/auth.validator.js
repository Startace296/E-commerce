const EMAIL_RE = /^\S+@\S+\.\S+$/;

const str = (v) => (typeof v === 'string' ? v.trim() : '');

// Trả thông báo lỗi nếu mật khẩu mới không đạt yêu cầu, null nếu hợp lệ
function checkNewPassword(password) {
  if (!password) return 'Vui lòng nhập mật khẩu';
  if (password.length < 6) return 'Mật khẩu tối thiểu 6 ký tự';
  // bcrypt chỉ dùng 72 byte đầu, phần dư bị bỏ qua âm thầm
  if (Buffer.byteLength(password) > 72) return 'Mật khẩu quá dài';
  return null;
}

export function validateRegister(body = {}) {
  const errors = {};
  const name = str(body.name);
  const email = str(body.email).toLowerCase();
  const password = typeof body.password === 'string' ? body.password : '';

  if (!name) errors.name = 'Vui lòng nhập họ tên';
  else if (name.length > 50) errors.name = 'Họ tên tối đa 50 ký tự';

  if (!email) errors.email = 'Vui lòng nhập email';
  else if (!EMAIL_RE.test(email)) errors.email = 'Email không hợp lệ';

  const pwError = checkNewPassword(password);
  if (pwError) errors.password = pwError;

  return { errors, data: { name, email, password } };
}

export function validateChangePassword(body = {}) {
  const errors = {};
  const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
  const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';

  if (!currentPassword) errors.currentPassword = 'Vui lòng nhập mật khẩu hiện tại';

  const pwError = checkNewPassword(newPassword);
  if (pwError) errors.newPassword = pwError === 'Vui lòng nhập mật khẩu' ? 'Vui lòng nhập mật khẩu mới' : pwError;
  else if (newPassword === currentPassword) errors.newPassword = 'Mật khẩu mới phải khác mật khẩu hiện tại';

  return { errors, data: { currentPassword, newPassword } };
}

export function validateLogin(body = {}) {
  const errors = {};
  const email = str(body.email).toLowerCase();
  const password = typeof body.password === 'string' ? body.password : '';

  if (!email) errors.email = 'Vui lòng nhập email';
  if (!password) errors.password = 'Vui lòng nhập mật khẩu';

  return { errors, data: { email, password } };
}

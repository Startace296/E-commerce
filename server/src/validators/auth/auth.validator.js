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

// Link trong email: token ngẫu nhiên, sai định dạng thì coi như link hỏng
const EMAIL_TOKEN_RE = /^[\w-]{20,100}$/;
const LINK_ERROR = 'Đường link không hợp lệ';

function checkEmail(email) {
  if (!email) return 'Vui lòng nhập email';
  return EMAIL_RE.test(email) ? null : 'Email không hợp lệ';
}

export function validateForgotPassword(body = {}) {
  const email = str(body.email).toLowerCase();
  const error = checkEmail(email);
  return { errors: error ? { email: error } : {}, data: { email } };
}

export function validateResetPassword(body = {}) {
  const errors = {};
  const token = str(body.token);
  const password = typeof body.password === 'string' ? body.password : '';
  if (!EMAIL_TOKEN_RE.test(token)) errors.token = LINK_ERROR;
  const pwError = checkNewPassword(password);
  if (pwError) errors.password = pwError;
  return { errors, data: { token, password } };
}

export function validateVerifyEmail(body = {}) {
  const token = str(body.token);
  return { errors: EMAIL_TOKEN_RE.test(token) ? {} : { token: LINK_ERROR }, data: { token } };
}

// email (tùy chọn): sửa lại địa chỉ đã nhập sai lúc đăng ký
export function validateResendVerification(body = {}) {
  if (body.email === undefined) return { errors: {}, data: {} };
  const email = str(body.email).toLowerCase();
  const error = checkEmail(email);
  return { errors: error ? { email: error } : {}, data: { email } };
}

export function validateLogin(body = {}) {
  const errors = {};
  const email = str(body.email).toLowerCase();
  const password = typeof body.password === 'string' ? body.password : '';

  if (!email) errors.email = 'Vui lòng nhập email';
  if (!password) errors.password = 'Vui lòng nhập mật khẩu';

  return { errors, data: { email, password } };
}

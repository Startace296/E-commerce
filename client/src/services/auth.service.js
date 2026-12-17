import api from "@/lib/api";

// Server tự đặt cookie httpOnly khi register/login thành công; ở đây chỉ nhận user.

export async function register({ name, email, password }) {
  const { data } = await api.post("/auth/register", { name, email, password });
  return data.user;
}

export async function login({ email, password }) {
  const { data } = await api.post("/auth/login", { email, password });
  return data.user;
}

export async function logout() {
  await api.post("/auth/logout");
}

export async function logoutAll() {
  await api.post("/auth/logout-all");
}

// Server thu hồi mọi phiên cũ và cấp phiên mới cho thiết bị này (cookie mới)
export async function changePassword({ currentPassword, newPassword }) {
  const { data } = await api.patch("/auth/password", { currentPassword, newPassword });
  return data.user;
}

export async function forgotPassword(email) {
  const { data } = await api.post("/auth/forgot-password", { email });
  return data.message;
}

// Server thu hồi mọi phiên và xóa cookie của trình duyệt này: phải đăng nhập lại
export async function resetPassword({ token, password }) {
  const { data } = await api.post("/auth/reset-password", { token, password });
  return data.message;
}

export async function verifyEmail(token) {
  await api.post("/auth/verify-email", { token });
}

// email: chỉ truyền khi sửa lại địa chỉ đã nhập sai lúc đăng ký
export async function resendVerification(email) {
  const { data } = await api.post("/auth/verify-email/resend", email ? { email } : {});
  return data; // { message, user }
}

export async function getMe() {
  const { data } = await api.get("/auth/me");
  return data.user;
}

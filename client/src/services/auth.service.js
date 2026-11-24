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

// Thu hồi mọi phiên của user trên mọi thiết bị
export async function logoutAll() {
  await api.post("/auth/logout-all");
}

// Server thu hồi mọi phiên cũ và cấp phiên mới cho thiết bị này (cookie mới)
export async function changePassword({ currentPassword, newPassword }) {
  const { data } = await api.patch("/auth/password", { currentPassword, newPassword });
  return data.user;
}

export async function getMe() {
  const { data } = await api.get("/auth/me");
  return data.user;
}

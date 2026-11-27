import axios from "axios";
import { useAuthStore } from "@/store/authStore";

// Trên server (Server Component) phải gọi thẳng URL đầy đủ của Express;
// trên trình duyệt thì gọi /api để đi qua rewrite trong next.config.mjs.
// Nhờ rewrite, trình duyệt coi API là cùng domain -> cookie httpOnly tự gửi kèm,
// không cần gắn token thủ công và không vướng CORS.
const isBrowser = typeof window !== "undefined";
const baseURL = isBrowser ? "/api" : `${process.env.API_URL || "http://localhost:5000"}/api`;

const api = axios.create({ baseURL, withCredentials: true });

// 401 từ các URL này không kích hoạt refresh:
// - login/register: 401 là lỗi form (sai mật khẩu)
// - refresh: chính nó thất bại thì không refresh tiếp (tránh vòng lặp)
// - logout: không cần
const NO_REFRESH_URLS = ["/auth/login", "/auth/register", "/auth/refresh", "/auth/logout"];

// Gộp nhiều request cùng bị 401 vào MỘT lần gọi /auth/refresh.
// Nếu mỗi request tự refresh, request thứ 2 sẽ gửi refresh token vừa bị xoay vòng.
let refreshPromise = null;

export function refreshSession() {
  if (!refreshPromise) {
    refreshPromise = api
      .post("/auth/refresh")
      .then((res) => {
        useAuthStore.getState().setUser(res.data.user);
        return res.data.user;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

// Access token (15 phút) hết hạn -> API trả 401 -> tự refresh rồi gửi lại request gốc.
// Người dùng không nhận ra gì. Refresh thất bại (phiên hết hạn/bị thu hồi) -> clearUser,
// AuthGuard sẽ đưa về /login.
api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const { config, response } = error;
    const shouldRefresh =
      isBrowser && response?.status === 401 && config && !NO_REFRESH_URLS.includes(config.url);

    if (!shouldRefresh) return Promise.reject(error);

    // Đã refresh rồi mà gửi lại vẫn 401 -> bỏ cuộc
    if (config._retried) {
      useAuthStore.getState().clearUser();
      return Promise.reject(error);
    }

    try {
      await refreshSession();
    } catch {
      useAuthStore.getState().clearUser();
      return Promise.reject(error);
    }

    config._retried = true;
    return api(config);
  }
);

// Lấy thông báo lỗi + lỗi theo field từ response của Express
export function parseApiError(error, fallback = "Đã có lỗi xảy ra, vui lòng thử lại") {
  const data = error?.response?.data;
  if (!error?.response) {
    return { message: "Không kết nối được máy chủ", fieldErrors: {}, status: 0 };
  }
  return { message: data?.message || fallback, fieldErrors: data?.errors || {}, status: error.response.status };
}

export default api;

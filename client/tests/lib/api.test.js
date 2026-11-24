import { afterEach, beforeEach, describe, expect, it } from "vitest";
import api, { parseApiError, refreshSession } from "@/lib/api";
import { useAuthStore } from "@/store/authStore";

// "Server" giả: mỗi URL -> hàm xử lý trả [status, data]. Ghi lại mọi request đã gọi.
let routes;
let calls;
const originalAdapter = api.defaults.adapter;

function mockAdapter(config) {
  calls.push(config.url);
  const handler = routes[config.url];
  const [status, data] = handler ? handler(config) : [404, { message: "not found" }];
  // Giả lập độ trễ mạng để các request song song thật sự chồng lên nhau
  return new Promise((resolve, reject) =>
    setTimeout(() => {
      if (status < 400) resolve({ status, data, headers: {}, config });
      else reject(Object.assign(new Error(`HTTP ${status}`), { config, response: { status, data } }));
    }, 5)
  );
}

const count = (url) => calls.filter((u) => u === url).length;
const refreshedUser = { _id: "1", name: "Lan", role: "user" };

beforeEach(() => {
  calls = [];
  routes = {};
  api.defaults.adapter = mockAdapter;
  useAuthStore.setState({ user: { name: "Lan" }, status: "authenticated" });
});

afterEach(() => {
  api.defaults.adapter = originalAdapter;
});

// Access token "hết hạn" cho tới khi /auth/refresh được gọi thành công
function simulateExpiredAccess({ refreshOk = true } = {}) {
  let refreshed = false;
  routes["/auth/refresh"] = () => {
    if (!refreshOk) return [401, { message: "Phiên đăng nhập đã hết hạn" }];
    refreshed = true;
    return [200, { user: refreshedUser }];
  };
  routes["/orders"] = () => (refreshed ? [200, { orders: [1, 2] }] : [401, { message: "expired" }]);
  routes["/cart"] = () => (refreshed ? [200, { items: [] }] : [401, { message: "expired" }]);
}

describe("api client: cookie", () => {
  it("gửi kèm cookie (withCredentials) và không tự gắn header Authorization", async () => {
    routes["/x"] = () => [200, {}];
    const res = await api.get("/x");
    expect(res.config.withCredentials).toBe(true);
    expect(res.config.headers.Authorization).toBeUndefined();
  });
});

describe("api client: tự refresh khi access token hết hạn", () => {
  it("401 -> gọi /auth/refresh -> gửi lại request gốc thành công", async () => {
    simulateExpiredAccess();
    const res = await api.get("/orders");

    expect(res.data).toEqual({ orders: [1, 2] });
    expect(calls).toEqual(["/orders", "/auth/refresh", "/orders"]);
    expect(useAuthStore.getState()).toMatchObject({ user: refreshedUser, status: "authenticated" });
  });

  it("nhiều request cùng 401 -> chỉ gọi /auth/refresh MỘT lần, tất cả đều được gửi lại", async () => {
    simulateExpiredAccess();
    const [a, b, c] = await Promise.all([api.get("/orders"), api.get("/cart"), api.get("/orders")]);

    expect(a.data.orders).toEqual([1, 2]);
    expect(b.data.items).toEqual([]);
    expect(c.data.orders).toEqual([1, 2]);
    expect(count("/auth/refresh")).toBe(1);
  });

  it("refresh thất bại -> clearUser và trả lỗi gốc", async () => {
    simulateExpiredAccess({ refreshOk: false });
    await expect(api.get("/orders")).rejects.toMatchObject({ response: { status: 401 } });

    expect(useAuthStore.getState()).toMatchObject({ user: null, status: "unauthenticated" });
    expect(count("/orders")).toBe(1); // không gửi lại
  });

  it("refresh xong mà gửi lại vẫn 401 -> bỏ cuộc, không lặp vô hạn", async () => {
    routes["/auth/refresh"] = () => [200, { user: refreshedUser }];
    routes["/orders"] = () => [401, { message: "nope" }];

    await expect(api.get("/orders")).rejects.toThrow();
    expect(calls).toEqual(["/orders", "/auth/refresh", "/orders"]);
    expect(useAuthStore.getState().status).toBe("unauthenticated");
  });

  it.each(["/auth/login", "/auth/register", "/auth/logout"])(
    "401 từ %s -> không refresh, không đụng tới store",
    async (url) => {
      routes[url] = () => [401, { message: "Email hoặc mật khẩu không đúng" }];
      await expect(api.post(url)).rejects.toThrow();
      expect(count("/auth/refresh")).toBe(0);
      expect(useAuthStore.getState().status).toBe("authenticated");
    }
  );

  it("lỗi khác 401 -> không refresh", async () => {
    routes["/x"] = () => [500, {}];
    await expect(api.get("/x")).rejects.toThrow();
    expect(count("/auth/refresh")).toBe(0);
    expect(useAuthStore.getState().status).toBe("authenticated");
  });

  it("refreshSession gọi lần 2 sau khi lần 1 xong -> refresh lại (không giữ promise cũ)", async () => {
    routes["/auth/refresh"] = () => [200, { user: refreshedUser }];
    await refreshSession();
    await refreshSession();
    expect(count("/auth/refresh")).toBe(2);
  });
});

describe("parseApiError", () => {
  it("lấy message + lỗi field, và báo lỗi mạng", () => {
    expect(parseApiError({ response: { data: { message: "M", errors: { email: "E" } } } })).toEqual({
      message: "M",
      fieldErrors: { email: "E" },
    });
    expect(parseApiError(new Error("Network Error")).message).toMatch(/máy chủ/);
  });
});

import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { proxy, config } from "@/proxy";

const makeRequest = (path, cookie) =>
  new NextRequest(`http://localhost:3000${path}`, {
    headers: cookie ? { cookie } : {},
  });

describe("proxy (chặn route bảo vệ từ server)", () => {
  it("không có cookie -> redirect 307 về /login kèm redirect", () => {
    const res = proxy(makeRequest("/profile"));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://localhost:3000/login?redirect=%2Fprofile");
  });

  it("giữ cả query string trong redirect", () => {
    const res = proxy(makeRequest("/profile/orders?page=2"));
    const location = new URL(res.headers.get("location"));
    expect(location.pathname).toBe("/login");
    expect(location.searchParams.get("redirect")).toBe("/profile/orders?page=2");
  });

  it("có cookie refreshToken -> cho đi tiếp", () => {
    const res = proxy(makeRequest("/profile", "refreshToken=abc"));
    expect(res.headers.get("location")).toBeNull();
    expect(res.headers.get("x-middleware-next")).toBe("1");
  });

  it("cookie khác tên không được tính", () => {
    const res = proxy(makeRequest("/profile", "other=1"));
    expect(res.status).toBe(307);
  });

  it("chỉ có accessToken (không có refresh) -> vẫn chuyển về login", () => {
    const res = proxy(makeRequest("/profile", "accessToken=abc"));
    expect(res.status).toBe(307);
  });

  it("matcher bao gồm /profile và /admin", () => {
    expect(config.matcher).toContain("/profile/:path*");
    expect(config.matcher).toContain("/admin/:path*");
    // Thanh toán, đơn hàng cần đăng nhập; giỏ hàng thì không (khách có giỏ ở trình duyệt)
    expect(config.matcher).toEqual(expect.arrayContaining(["/checkout", "/orders/:path*"]));
    expect(config.matcher).not.toContain("/cart/:path*");
    // /checkout/* cần đăng nhập, trừ trang MoMo chuyển khách quay về (server xác thực bằng chữ ký)
    const sub = new RegExp(`^${config.matcher.find((m) => m.startsWith("/checkout/"))}$`);
    expect(sub.test("/checkout/success")).toBe(true);
    expect(sub.test("/checkout/momo-return")).toBe(false);
  });
});

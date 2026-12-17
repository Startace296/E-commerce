import { describe, expect, it } from "vitest";
import { contentSecurityPolicy, securityHeaders } from "../security-headers.mjs";

describe("security headers", () => {
  it("production: không có unsafe-eval, chặn iframe, cho ảnh Cloudinary, có HSTS", () => {
    const csp = contentSecurityPolicy(false);
    expect(csp).not.toContain("unsafe-eval");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toMatch(/img-src [^;]*https:\/\/res\.cloudinary\.com/);
    expect(securityHeaders(false).map((h) => h.key)).toContain("Strict-Transport-Security");
  });

  it("dev: cho eval + WebSocket (hot reload), không HSTS", () => {
    expect(contentSecurityPolicy(true)).toMatch(/'unsafe-eval'.*connect-src 'self' ws:/);
    expect(securityHeaders(true).map((h) => h.key)).not.toContain("Strict-Transport-Security");
  });
});

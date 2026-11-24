import { describe, expect, it } from "vitest";
import { loginUrl, safeRedirect } from "@/lib/redirect";
import { validateLogin, validateRegister } from "@/lib/validators";

describe("safeRedirect", () => {
  it.each([
    ["/profile", "/profile"],
    ["/cart?x=1", "/cart?x=1"],
    [null, "/"],
    ["", "/"],
    ["https://evil.com", "/"],
    ["//evil.com", "/"],
    ["/\\evil.com", "/"],
    ["javascript:alert(1)", "/"],
  ])("%s -> %s", (input, expected) => {
    expect(safeRedirect(input)).toBe(expected);
  });

  it("loginUrl gắn redirect (trừ trang chủ)", () => {
    expect(loginUrl("/")).toBe("/login");
    expect(loginUrl("/profile")).toBe("/login?redirect=%2Fprofile");
  });
});

describe("validators", () => {
  it("validateLogin", () => {
    expect(validateLogin({ email: "", password: "" })).toEqual({
      email: expect.any(String),
      password: expect.any(String),
    });
    expect(validateLogin({ email: "bad", password: "x" }).email).toBeDefined();
    expect(validateLogin({ email: "a@b.co", password: "x" })).toEqual({});
  });

  it("validateRegister", () => {
    const ok = { name: "An", email: "a@b.co", password: "secret1", confirmPassword: "secret1" };
    expect(validateRegister(ok)).toEqual({});
    expect(validateRegister({ ...ok, name: "  " }).name).toBeDefined();
    expect(validateRegister({ ...ok, password: "123", confirmPassword: "123" }).password).toBeDefined();
    expect(validateRegister({ ...ok, confirmPassword: "khac" }).confirmPassword).toBeDefined();
  });
});


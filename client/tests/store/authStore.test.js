import { describe, expect, it } from "vitest";
import { useAuthStore, selectIsAdmin, selectIsAuthenticated } from "@/store/authStore";

const user = { _id: "1", name: "An", email: "an@test.com", role: "user" };

describe("authStore", () => {
  it("trạng thái ban đầu là loading, chưa có user", () => {
    expect(useAuthStore.getState()).toMatchObject({ user: null, status: "loading" });
  });

  it("setUser -> authenticated", () => {
    useAuthStore.getState().setUser(user);
    expect(useAuthStore.getState()).toMatchObject({ user, status: "authenticated" });
  });

  it("clearUser -> unauthenticated", () => {
    useAuthStore.getState().setUser(user);
    useAuthStore.getState().clearUser();
    expect(useAuthStore.getState()).toMatchObject({ user: null, status: "unauthenticated" });
  });

  it("không ghi gì vào localStorage (token chỉ nằm trong cookie httpOnly)", () => {
    useAuthStore.getState().setUser(user);
    expect(localStorage.length).toBe(0);
    expect(useAuthStore.getState()).not.toHaveProperty("token");
  });

  it("selectors", () => {
    expect(selectIsAuthenticated({ status: "loading" })).toBe(false);
    expect(selectIsAuthenticated({ status: "unauthenticated" })).toBe(false);
    expect(selectIsAuthenticated({ status: "authenticated" })).toBe(true);
    expect(selectIsAdmin({ user })).toBe(false);
    expect(selectIsAdmin({ user: { ...user, role: "admin" } })).toBe(true);
    expect(selectIsAdmin({ user: null })).toBe(false);
  });
});

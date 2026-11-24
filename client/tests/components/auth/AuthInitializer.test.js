import { describe, expect, it, vi } from "vitest";
import { render, waitFor } from "@testing-library/react";
import { useAuthStore } from "@/store/authStore";
import { getMe } from "@/services/auth.service";
import AuthInitializer from "@/components/auth/AuthInitializer";

vi.mock("@/services/auth.service", () => ({ getMe: vi.fn() }));

describe("AuthInitializer", () => {
  it("cookie hợp lệ (/me trả user) -> authenticated", async () => {
    getMe.mockResolvedValue({ name: "Lan", role: "user" });
    render(<AuthInitializer />);

    await waitFor(() => expect(useAuthStore.getState().status).toBe("authenticated"));
    expect(useAuthStore.getState().user).toEqual({ name: "Lan", role: "user" });
    expect(getMe).toHaveBeenCalledTimes(1);
  });

  it("chưa đăng nhập (/me trả 401) -> unauthenticated", async () => {
    getMe.mockRejectedValue({ response: { status: 401 } });
    render(<AuthInitializer />);
    await waitFor(() => expect(useAuthStore.getState().status).toBe("unauthenticated"));
    expect(useAuthStore.getState().user).toBeNull();
  });

  it("lỗi mạng -> unauthenticated (không treo ở loading)", async () => {
    getMe.mockRejectedValue(new Error("Network Error"));
    render(<AuthInitializer />);
    await waitFor(() => expect(useAuthStore.getState().status).toBe("unauthenticated"));
  });

  it("xóa key 'auth' cũ trong localStorage (bản trước khi dùng cookie), không đụng key khác", async () => {
    localStorage.setItem("auth", JSON.stringify({ state: { token: "eyJ.old", user: { name: "Lan" } }, version: 0 }));
    localStorage.setItem("khac", "giu-nguyen");
    getMe.mockResolvedValue({ name: "Lan", role: "user" });
    render(<AuthInitializer />);

    expect(localStorage.getItem("auth")).toBeNull();
    expect(localStorage.getItem("khac")).toBe("giu-nguyen");
    await waitFor(() => expect(useAuthStore.getState().status).toBe("authenticated"));
  });

  it("storage bị chặn (ném lỗi) -> vẫn chạy bình thường", async () => {
    const spy = vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
      throw new Error("SecurityError");
    });
    getMe.mockRejectedValue({ response: { status: 401 } });
    try {
      render(<AuthInitializer />);
      await waitFor(() => expect(useAuthStore.getState().status).toBe("unauthenticated"));
    } finally {
      spy.mockRestore();
    }
  });
});

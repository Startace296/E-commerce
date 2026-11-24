import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { nav, resetNav } from "../../helpers/navigation-mock";
import { useAuthStore } from "@/store/authStore";
import { logoutAll } from "@/services/auth.service";
import ProfileInfo from "@/components/auth/ProfileInfo";

vi.mock("next/navigation", async () => (await import("../../helpers/navigation-mock")).navigationMock());
vi.mock("@/services/auth.service", () => ({ logoutAll: vi.fn(), changePassword: vi.fn() }));

const user = { name: "Lan", email: "lan@test.com", role: "user", createdAt: "2026-01-15T00:00:00Z" };

beforeEach(() => {
  resetNav({ pathname: "/profile" });
  useAuthStore.setState({ status: "authenticated", user });
});

describe("ProfileInfo", () => {
  it("hiển thị thông tin user", () => {
    render(<ProfileInfo />);
    expect(screen.getByText("Lan")).toBeInTheDocument();
    expect(screen.getByText("lan@test.com")).toBeInTheDocument();
    expect(screen.getByText("Khách hàng")).toBeInTheDocument();
  });

  it("đăng xuất khỏi tất cả thiết bị sau khi xác nhận", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    logoutAll.mockResolvedValue();
    render(<ProfileInfo />);

    await userEvent.click(screen.getByRole("button", { name: "Đăng xuất khỏi tất cả thiết bị" }));

    expect(logoutAll).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(useAuthStore.getState().status).toBe("unauthenticated"));
    expect(nav.router.push).toHaveBeenCalledWith("/login");
  });

  it("bấm Hủy ở hộp xác nhận -> không làm gì", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(false);
    render(<ProfileInfo />);
    await userEvent.click(screen.getByRole("button", { name: "Đăng xuất khỏi tất cả thiết bị" }));
    expect(logoutAll).not.toHaveBeenCalled();
    expect(useAuthStore.getState().status).toBe("authenticated");
  });

  it("API lỗi -> hiện thông báo, vẫn giữ đăng nhập", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    logoutAll.mockRejectedValue({ response: { status: 500, data: { message: "Lỗi máy chủ" } } });
    render(<ProfileInfo />);

    await userEvent.click(screen.getByRole("button", { name: "Đăng xuất khỏi tất cả thiết bị" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Lỗi máy chủ");
    expect(useAuthStore.getState().status).toBe("authenticated");
    expect(screen.getByRole("button", { name: "Đăng xuất khỏi tất cả thiết bị" })).toBeEnabled();
  });
});

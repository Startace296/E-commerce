import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { nav, resetNav } from "../../helpers/navigation-mock";
import { useAuthStore } from "@/store/authStore";
import { logout } from "@/services/auth.service";
import Header from "@/components/layout/Header";

vi.mock("next/navigation", async () => (await import("../../helpers/navigation-mock")).navigationMock());
vi.mock("@/services/auth.service", () => ({ logout: vi.fn() }));

beforeEach(() => resetNav());

describe("Header", () => {
  it("đang kiểm tra -> không hiện link đăng nhập lẫn tên user", () => {
    render(<Header />);
    expect(screen.queryByText("Đăng nhập")).not.toBeInTheDocument();
    expect(screen.queryByText(/Xin chào/)).not.toBeInTheDocument();
  });

  it("chưa đăng nhập -> hiện Đăng nhập / Đăng ký", () => {
    useAuthStore.setState({ status: "unauthenticated" });
    render(<Header />);
    expect(screen.getByRole("link", { name: "Đăng nhập" })).toHaveAttribute("href", "/login");
    expect(screen.getByRole("link", { name: "Đăng ký" })).toHaveAttribute("href", "/register");
  });

  it("đã đăng nhập -> hiện tên user; Đăng xuất gọi API xóa cookie rồi xóa store", async () => {
    logout.mockResolvedValue();
    useAuthStore.setState({ status: "authenticated", user: { name: "Lan", role: "user" } });
    render(<Header />);

    expect(screen.getByRole("link", { name: "Tài khoản: Lan" })).toHaveAttribute("href", "/profile");
    expect(screen.queryByRole("link", { name: /quản trị/i })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Đăng xuất" }));

    expect(logout).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(useAuthStore.getState().status).toBe("unauthenticated"));
    expect(nav.router.push).toHaveBeenCalledWith("/login");
    expect(screen.getByRole("link", { name: "Đăng nhập" })).toBeInTheDocument();
  });

  it("API logout lỗi mạng -> vẫn đăng xuất trên giao diện", async () => {
    logout.mockRejectedValue(new Error("Network Error"));
    useAuthStore.setState({ status: "authenticated", user: { name: "Lan", role: "user" } });
    render(<Header />);

    await userEvent.click(screen.getByRole("button", { name: "Đăng xuất" }));

    await waitFor(() => expect(useAuthStore.getState().status).toBe("unauthenticated"));
    expect(nav.router.push).toHaveBeenCalledWith("/login");
  });

  it("admin có nút 'Trang quản trị' tới /admin", () => {
    useAuthStore.setState({ status: "authenticated", user: { name: "Boss", role: "admin" } });
    render(<Header />);
    const link = screen.getByRole("link", { name: "Trang quản trị" });
    expect(link).toHaveAttribute("href", "/admin");
    expect(link).toBeVisible();
  });
});

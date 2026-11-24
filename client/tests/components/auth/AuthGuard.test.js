import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { nav, resetNav } from "../../helpers/navigation-mock";
import { useAuthStore } from "@/store/authStore";
import AuthGuard from "@/components/auth/AuthGuard";

vi.mock("next/navigation", async () => (await import("../../helpers/navigation-mock")).navigationMock());

const user = { _id: "1", name: "An", role: "user" };
const admin = { ...user, role: "admin" };

beforeEach(() => resetNav({ pathname: "/profile" }));

const renderGuard = (props) =>
  render(
    <AuthGuard {...props}>
      <p>Nội dung bí mật</p>
    </AuthGuard>
  );

describe("AuthGuard", () => {
  it("đang kiểm tra (/me chưa trả về) -> loading, chưa redirect", () => {
    renderGuard();
    expect(screen.getByText(/Đang kiểm tra đăng nhập/)).toBeInTheDocument();
    expect(screen.queryByText("Nội dung bí mật")).not.toBeInTheDocument();
    expect(nav.router.replace).not.toHaveBeenCalled();
  });

  it("chưa đăng nhập -> chuyển về /login kèm redirect", () => {
    useAuthStore.setState({ status: "unauthenticated" });
    renderGuard();
    expect(nav.router.replace).toHaveBeenCalledWith("/login?redirect=%2Fprofile");
    expect(screen.queryByText("Nội dung bí mật")).not.toBeInTheDocument();
  });

  it("đã đăng nhập -> hiển thị nội dung", () => {
    useAuthStore.setState({ status: "authenticated", user });
    renderGuard();
    expect(screen.getByText("Nội dung bí mật")).toBeInTheDocument();
    expect(nav.router.replace).not.toHaveBeenCalled();
  });

  it("đang xem mà phiên hết hạn (API trả 401) -> chuyển về /login", () => {
    useAuthStore.setState({ status: "authenticated", user });
    renderGuard();
    act(() => useAuthStore.getState().clearUser());
    expect(nav.router.replace).toHaveBeenCalledWith("/login?redirect=%2Fprofile");
    expect(screen.queryByText("Nội dung bí mật")).not.toBeInTheDocument();
  });

  it("adminOnly: user thường bị đưa về trang chủ", () => {
    useAuthStore.setState({ status: "authenticated", user });
    renderGuard({ adminOnly: true });
    expect(nav.router.replace).toHaveBeenCalledWith("/");
    expect(screen.queryByText("Nội dung bí mật")).not.toBeInTheDocument();
  });

  it("adminOnly: admin được vào", () => {
    useAuthStore.setState({ status: "authenticated", user: admin });
    renderGuard({ adminOnly: true });
    expect(screen.getByText("Nội dung bí mật")).toBeInTheDocument();
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { nav, resetNav } from "../../helpers/navigation-mock";
import { useAuthStore } from "@/store/authStore";
import { login } from "@/services/auth.service";
import LoginForm from "@/components/auth/LoginForm";

vi.mock("next/navigation", async () => (await import("../../helpers/navigation-mock")).navigationMock());
vi.mock("@/services/auth.service", () => ({ login: vi.fn() }));

const user = { _id: "1", name: "An", email: "an@test.com", role: "user" };

beforeEach(() => {
  resetNav({ pathname: "/login" });
  useAuthStore.setState({ status: "unauthenticated" });
});

const fill = async (email, password) => {
  const ue = userEvent.setup();
  if (email) await ue.type(screen.getByLabelText("Email"), email);
  if (password) await ue.type(screen.getByLabelText("Mật khẩu"), password);
  await ue.click(screen.getByRole("button", { name: "Đăng nhập" }));
};

describe("LoginForm", () => {
  it("báo lỗi khi bỏ trống và không gọi API", async () => {
    render(<LoginForm />);
    await fill();
    expect(screen.getByText("Vui lòng nhập email")).toBeInTheDocument();
    expect(screen.getByText("Vui lòng nhập mật khẩu")).toBeInTheDocument();
    expect(login).not.toHaveBeenCalled();
  });

  it("đăng nhập thành công -> lưu user vào store và chuyển về trang chủ (chỉ 1 lần)", async () => {
    login.mockResolvedValue(user);
    render(<LoginForm />);
    await fill("an@test.com", "secret123");

    expect(login).toHaveBeenCalledWith({ email: "an@test.com", password: "secret123" });
    expect(useAuthStore.getState()).toMatchObject({ user, status: "authenticated" });
    await waitFor(() => expect(nav.router.replace).toHaveBeenCalledWith("/"));
    expect(nav.router.replace).toHaveBeenCalledTimes(1);
  });

  it("chuyển về ?redirect= sau khi đăng nhập", async () => {
    resetNav({ pathname: "/login", search: "redirect=%2Fprofile" });
    login.mockResolvedValue(user);
    render(<LoginForm />);
    await fill("an@test.com", "secret123");
    await waitFor(() => expect(nav.router.replace).toHaveBeenCalledWith("/profile"));
  });

  it("admin đăng nhập (không có ?redirect=) -> vào thẳng /admin", async () => {
    login.mockResolvedValue({ ...user, role: "admin" });
    render(<LoginForm />);
    await fill("an@test.com", "secret123");
    await waitFor(() => expect(nav.router.replace).toHaveBeenCalledWith("/admin"));
    expect(nav.router.replace).toHaveBeenCalledTimes(1);
  });

  it("admin có ?redirect= -> quay lại đúng trang đó", async () => {
    resetNav({ pathname: "/login", search: "redirect=%2Fadmin%2Fproducts" });
    login.mockResolvedValue({ ...user, role: "admin" });
    render(<LoginForm />);
    await fill("an@test.com", "secret123");
    await waitFor(() => expect(nav.router.replace).toHaveBeenCalledWith("/admin/products"));
  });

  it("bỏ qua redirect ra domain ngoài", async () => {
    resetNav({ pathname: "/login", search: "redirect=https://evil.com" });
    login.mockResolvedValue(user);
    render(<LoginForm />);
    await fill("an@test.com", "secret123");
    await waitFor(() => expect(nav.router.replace).toHaveBeenCalledWith("/"));
  });

  it("bị rate limit (429) -> hiện thông báo thử lại sau", async () => {
    login.mockRejectedValue({
      response: { status: 429, data: { message: "Bạn đã nhập sai quá nhiều lần. Vui lòng thử lại sau 15 phút." } },
    });
    render(<LoginForm />);
    await fill("an@test.com", "secret123");
    expect(await screen.findByRole("alert")).toHaveTextContent("thử lại sau 15 phút");
  });

  it("hiển thị lỗi từ server khi sai mật khẩu", async () => {
    login.mockRejectedValue({ response: { status: 401, data: { message: "Email hoặc mật khẩu không đúng" } } });
    render(<LoginForm />);
    await fill("an@test.com", "wrongpass");

    expect(await screen.findByRole("alert")).toHaveTextContent("Email hoặc mật khẩu không đúng");
    expect(useAuthStore.getState().status).toBe("unauthenticated");
    expect(screen.getByRole("button", { name: "Đăng nhập" })).toBeEnabled();
  });

  it("đã đăng nhập mà vào /login -> bị chuyển đi", async () => {
    useAuthStore.setState({ status: "authenticated", user });
    render(<LoginForm />);
    await waitFor(() => expect(nav.router.replace).toHaveBeenCalledWith("/"));
  });

  // Next.js (cacheComponents) giữ trang /login ở dạng ẩn kèm state sau khi chuyển trang.
  // Đăng xuất rồi quay lại /login là thấy lại CHÍNH form này (không mount lại).
  it("đăng nhập rồi đăng xuất: form được giữ lại phải sạch, nút không kẹt 'Đang đăng nhập...'", async () => {
    login.mockResolvedValue(user);
    render(<LoginForm />);
    await fill("an@test.com", "secret123");

    // Đang chờ chuyển trang: nút vẫn khóa, mật khẩu đã bị xóa khỏi ô
    expect(screen.getByRole("button", { name: "Đang đăng nhập..." })).toBeDisabled();
    expect(screen.getByLabelText("Mật khẩu")).toHaveValue("");
    expect(screen.getByLabelText("Email")).toHaveValue("");

    act(() => useAuthStore.getState().clearUser()); // đăng xuất, component vẫn còn

    expect(screen.getByRole("button", { name: "Đăng nhập" })).toBeEnabled();
    expect(screen.getByLabelText("Mật khẩu")).toHaveValue("");

    // Đăng nhập lại được bình thường
    nav.router.replace.mockClear();
    await fill("an@test.com", "secret123");
    expect(login).toHaveBeenCalledTimes(2);
    await waitFor(() => expect(nav.router.replace).toHaveBeenCalledWith("/"));
  });

  it("đã đăng nhập sẵn mà vào /login: nút khóa trong lúc chuyển trang", () => {
    useAuthStore.setState({ status: "authenticated", user });
    render(<LoginForm />);
    expect(screen.getByRole("button", { name: "Đang đăng nhập..." })).toBeDisabled();
  });
});

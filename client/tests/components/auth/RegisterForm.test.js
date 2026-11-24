import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { nav, resetNav } from "../../helpers/navigation-mock";
import { useAuthStore } from "@/store/authStore";
import { register } from "@/services/auth.service";
import RegisterForm from "@/components/auth/RegisterForm";

vi.mock("next/navigation", async () => (await import("../../helpers/navigation-mock")).navigationMock());
vi.mock("@/services/auth.service", () => ({ register: vi.fn() }));

beforeEach(() => {
  resetNav({ pathname: "/register" });
  useAuthStore.setState({ status: "unauthenticated" });
});

async function fillForm({ name, email, password, confirm }) {
  const ue = userEvent.setup();
  if (name) await ue.type(screen.getByLabelText("Họ tên"), name);
  if (email) await ue.type(screen.getByLabelText("Email"), email);
  if (password) await ue.type(screen.getByLabelText("Mật khẩu"), password);
  if (confirm) await ue.type(screen.getByLabelText("Nhập lại mật khẩu"), confirm);
  await ue.click(screen.getByRole("button", { name: "Đăng ký" }));
}

describe("RegisterForm", () => {
  it("báo lỗi khi mật khẩu nhập lại không khớp", async () => {
    render(<RegisterForm />);
    await fillForm({ name: "An", email: "an@test.com", password: "secret123", confirm: "khac123" });
    expect(screen.getByText("Mật khẩu nhập lại không khớp")).toBeInTheDocument();
    expect(register).not.toHaveBeenCalled();
  });

  it("đăng ký thành công -> tự đăng nhập và chuyển trang", async () => {
    const user = { _id: "1", name: "An", email: "an@test.com", role: "user" };
    register.mockResolvedValue(user);
    render(<RegisterForm />);
    await fillForm({ name: " An ", email: "an@test.com", password: "secret123", confirm: "secret123" });

    // Không gửi confirmPassword lên server, name đã trim
    expect(register).toHaveBeenCalledWith({ name: "An", email: "an@test.com", password: "secret123" });
    expect(useAuthStore.getState()).toMatchObject({ user, status: "authenticated" });
    await waitFor(() => expect(nav.router.replace).toHaveBeenCalledWith("/"));
  });

  it("hiển thị lỗi theo field từ server (email đã tồn tại)", async () => {
    register.mockRejectedValue({
      response: {
        status: 409,
        data: { message: "Email đã được sử dụng", errors: { email: "Email đã được sử dụng" } },
      },
    });
    render(<RegisterForm />);
    await fillForm({ name: "An", email: "an@test.com", password: "secret123", confirm: "secret123" });

    expect(await screen.findByRole("alert")).toHaveTextContent("Email đã được sử dụng");
    expect(screen.getByLabelText("Email")).toHaveAttribute("aria-invalid", "true");
    expect(useAuthStore.getState().status).toBe("unauthenticated");
  });

  it("đăng ký rồi đăng xuất: form được giữ lại (Next.js giữ trang ẩn) phải sạch, nút không kẹt", async () => {
    register.mockResolvedValue({ _id: "1", name: "An", email: "an@test.com", role: "user" });
    render(<RegisterForm />);
    await fillForm({ name: "An", email: "an@test.com", password: "secret123", confirm: "secret123" });

    expect(screen.getByRole("button", { name: "Đang tạo tài khoản..." })).toBeDisabled();
    expect(screen.getByLabelText("Mật khẩu")).toHaveValue("");
    expect(screen.getByLabelText("Nhập lại mật khẩu")).toHaveValue("");

    act(() => useAuthStore.getState().clearUser());

    expect(screen.getByRole("button", { name: "Đăng ký" })).toBeEnabled();
    expect(screen.getByLabelText("Họ tên")).toHaveValue("");
  });
});

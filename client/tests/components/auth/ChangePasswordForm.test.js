import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useAuthStore } from "@/store/authStore";
import { changePassword } from "@/services/auth.service";
import ChangePasswordForm from "@/components/auth/ChangePasswordForm";

vi.mock("@/services/auth.service", () => ({ changePassword: vi.fn() }));

const user = { _id: "1", name: "Lan", email: "lan@test.com", role: "user" };

beforeEach(() => useAuthStore.setState({ status: "authenticated", user }));

async function submit({ current = "", next = "", confirm = "" } = {}) {
  const ue = userEvent.setup();
  if (current) await ue.type(screen.getByLabelText("Mật khẩu hiện tại"), current);
  if (next) await ue.type(screen.getByLabelText("Mật khẩu mới"), next);
  if (confirm) await ue.type(screen.getByLabelText("Nhập lại mật khẩu mới"), confirm);
  await ue.click(screen.getByRole("button", { name: "Đổi mật khẩu" }));
}

describe("ChangePasswordForm", () => {
  it("báo lỗi khi bỏ trống, không gọi API", async () => {
    render(<ChangePasswordForm />);
    await submit();
    expect(screen.getByText("Vui lòng nhập mật khẩu hiện tại")).toBeInTheDocument();
    expect(screen.getByText("Vui lòng nhập mật khẩu mới")).toBeInTheDocument();
    expect(changePassword).not.toHaveBeenCalled();
  });

  it("mật khẩu mới trùng mật khẩu cũ / nhập lại không khớp", async () => {
    render(<ChangePasswordForm />);
    await submit({ current: "oldpass123", next: "oldpass123", confirm: "khac" });
    expect(screen.getByText("Mật khẩu mới phải khác mật khẩu hiện tại")).toBeInTheDocument();
    expect(screen.getByText("Mật khẩu nhập lại không khớp")).toBeInTheDocument();
    expect(changePassword).not.toHaveBeenCalled();
  });

  it("thành công -> gọi API (không gửi confirmPassword), báo thành công, xóa form", async () => {
    changePassword.mockResolvedValue({ ...user, name: "Lan mới" });
    render(<ChangePasswordForm />);
    await submit({ current: "oldpass123", next: "newpass456", confirm: "newpass456" });

    expect(changePassword).toHaveBeenCalledWith({ currentPassword: "oldpass123", newPassword: "newpass456" });
    expect(await screen.findByRole("status")).toHaveTextContent("Đổi mật khẩu thành công");
    expect(screen.getByLabelText("Mật khẩu hiện tại")).toHaveValue("");
    expect(screen.getByLabelText("Mật khẩu mới")).toHaveValue("");
    expect(useAuthStore.getState()).toMatchObject({ status: "authenticated", user: { name: "Lan mới" } });
  });

  it("sai mật khẩu hiện tại -> hiện lỗi dưới ô, vẫn đăng nhập", async () => {
    changePassword.mockRejectedValue({
      response: {
        status: 400,
        data: { message: "Mật khẩu hiện tại không đúng", errors: { currentPassword: "Mật khẩu hiện tại không đúng" } },
      },
    });
    render(<ChangePasswordForm />);
    await submit({ current: "wrongpass", next: "newpass456", confirm: "newpass456" });

    expect(await screen.findByText("Mật khẩu hiện tại không đúng")).toBeInTheDocument();
    expect(screen.getByLabelText("Mật khẩu hiện tại")).toHaveAttribute("aria-invalid", "true");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(useAuthStore.getState().status).toBe("authenticated");
    expect(screen.getByRole("button", { name: "Đổi mật khẩu" })).toBeEnabled();
  });

  it("bị rate limit (429) -> hiện thông báo chung", async () => {
    changePassword.mockRejectedValue({
      response: { status: 429, data: { message: "Bạn đã nhập sai mật khẩu quá nhiều lần. Vui lòng thử lại sau 15 phút." } },
    });
    render(<ChangePasswordForm />);
    await submit({ current: "wrongpass", next: "newpass456", confirm: "newpass456" });
    expect(await screen.findByRole("alert")).toHaveTextContent("quá nhiều lần");
  });
});

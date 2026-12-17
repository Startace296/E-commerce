import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { resetNav } from "../../helpers/navigation-mock";
import { apiError } from "../../helpers/catalog-mock";
import { useAuthStore } from "@/store/authStore";
import { forgotPassword, getMe, resendVerification, resetPassword, verifyEmail } from "@/services/auth.service";
import ForgotPasswordForm from "@/components/auth/ForgotPasswordForm";
import ResetPasswordForm from "@/components/auth/ResetPasswordForm";
import VerifyEmail from "@/components/auth/VerifyEmail";
import VerifyEmailNotice from "@/components/auth/VerifyEmailNotice";

vi.mock("next/navigation", async () => (await import("../../helpers/navigation-mock")).navigationMock());
vi.mock("@/services/auth.service", () => ({
  forgotPassword: vi.fn(),
  resetPassword: vi.fn(),
  verifyEmail: vi.fn(),
  resendVerification: vi.fn(),
  getMe: vi.fn(),
}));

const unverified = { _id: "u1", name: "Lan", email: "lan@tset.com", role: "user", emailVerified: false };
const click = (name) => userEvent.click(screen.getByRole("button", { name }));

beforeEach(() => {
  vi.resetAllMocks();
  resetNav();
  useAuthStore.setState({ status: "unauthenticated", user: null });
});

describe("ForgotPasswordForm", () => {
  it("email sai -> báo lỗi, không gọi API; đúng -> hiện thông báo của server", async () => {
    forgotPassword.mockResolvedValue("Nếu email này có tài khoản, chúng tôi đã gửi link.");
    render(<ForgotPasswordForm />);
    await userEvent.type(screen.getByLabelText("Email"), "abc");
    await click("Gửi link đặt lại mật khẩu");
    expect(screen.getByText("Email không hợp lệ")).toBeInTheDocument();
    expect(forgotPassword).not.toHaveBeenCalled();

    await userEvent.type(screen.getByLabelText("Email"), "@test.com ");
    await click("Gửi link đặt lại mật khẩu");
    expect(forgotPassword).toHaveBeenCalledWith("abc@test.com");
    expect(await screen.findByRole("status")).toHaveTextContent("Nếu email này có tài khoản");
  });

  it("gửi quá nhiều (429) -> hiện lỗi", async () => {
    forgotPassword.mockRejectedValue(apiError(429, { message: "Bạn đã yêu cầu quá nhiều lần." }));
    render(<ForgotPasswordForm />);
    await userEvent.type(screen.getByLabelText("Email"), "a@test.com");
    await click("Gửi link đặt lại mật khẩu");
    expect(await screen.findByRole("alert")).toHaveTextContent("quá nhiều lần");
  });
});

describe("ResetPasswordForm", () => {
  const fill = async (pw, confirm = pw) => {
    await userEvent.type(screen.getByLabelText("Mật khẩu mới"), pw);
    await userEvent.type(screen.getByLabelText("Nhập lại mật khẩu mới"), confirm);
    await click("Đặt lại mật khẩu");
  };

  it("gửi token trong link, thành công -> xóa phiên ở trình duyệt, mời đăng nhập", async () => {
    resetNav({ search: "token=abc" });
    useAuthStore.setState({ status: "authenticated", user: unverified });
    resetPassword.mockResolvedValue("Đặt lại mật khẩu thành công.");
    render(<ResetPasswordForm />);
    await fill("matkhaumoi");
    expect(resetPassword).toHaveBeenCalledWith({ token: "abc", password: "matkhaumoi" });
    expect(await screen.findByRole("link", { name: "Đăng nhập" })).toHaveAttribute("href", "/login");
    expect(useAuthStore.getState().status).toBe("unauthenticated");
  });

  it("nhập lại không khớp -> không gọi API; link hết hạn -> báo lỗi và có lối gửi link mới", async () => {
    resetNav({ search: "token=abc" });
    resetPassword.mockRejectedValue(apiError(400, { message: "Đường link đã hết hạn" }));
    render(<ResetPasswordForm />);
    await fill("matkhaumoi", "khac");
    expect(screen.getByText("Mật khẩu nhập lại không khớp")).toBeInTheDocument();
    expect(resetPassword).not.toHaveBeenCalled();

    await userEvent.clear(screen.getByLabelText("Nhập lại mật khẩu mới"));
    await userEvent.type(screen.getByLabelText("Nhập lại mật khẩu mới"), "matkhaumoi");
    await click("Đặt lại mật khẩu");
    expect(await screen.findByRole("alert")).toHaveTextContent("hết hạn");
    expect(screen.getByRole("link", { name: "Gửi lại link mới" })).toHaveAttribute("href", "/forgot-password");
  });

  it("thiếu token -> khóa nút", () => {
    render(<ResetPasswordForm />);
    expect(screen.getByRole("alert")).toHaveTextContent("không hợp lệ");
    expect(screen.getByRole("button", { name: "Đặt lại mật khẩu" })).toBeDisabled();
  });
});

describe("VerifyEmail", () => {
  it("không tự xác thực khi mở trang; bấm nút mới gọi API, rồi cập nhật user đang đăng nhập", async () => {
    resetNav({ search: "token=abc" });
    useAuthStore.setState({ status: "authenticated", user: unverified });
    verifyEmail.mockResolvedValue();
    getMe.mockResolvedValue({ ...unverified, emailVerified: true });
    render(<VerifyEmail />);
    expect(verifyEmail).not.toHaveBeenCalled();
    await click("Xác thực email");
    expect(verifyEmail).toHaveBeenCalledWith("abc");
    expect(await screen.findByRole("status")).toHaveTextContent("đã được xác thực");
    await waitFor(() => expect(useAuthStore.getState().user.emailVerified).toBe(true));
  });

  it("link hết hạn khi chưa đăng nhập -> báo lỗi, dẫn tới đăng nhập để nhận link mới", async () => {
    resetNav({ search: "token=abc" });
    verifyEmail.mockRejectedValue(apiError(400, { message: "Đường link đã hết hạn" }));
    render(<VerifyEmail />);
    await click("Xác thực email");
    expect(await screen.findByRole("alert")).toHaveTextContent("hết hạn");
    expect(screen.getByRole("link")).toHaveAttribute("href", "/login?redirect=%2Fprofile");
  });
});

describe("VerifyEmailNotice", () => {
  it("chỉ hiện khi emailVerified === false (tài khoản cũ không có giá trị thì không)", () => {
    useAuthStore.setState({ status: "authenticated", user: { ...unverified, emailVerified: undefined } });
    const { container } = render(<VerifyEmailNotice />);
    expect(container).toBeEmptyDOMElement();
  });

  it("gửi lại email; sửa email nhập sai thì cập nhật user", async () => {
    useAuthStore.setState({ status: "authenticated", user: unverified });
    resendVerification.mockImplementation(async (email) => ({ message: "Đã gửi", user: { ...unverified, email: email ?? unverified.email } }));
    render(<VerifyEmailNotice />);
    await click("Gửi lại email");
    expect(resendVerification).toHaveBeenCalledWith(undefined);
    expect(await screen.findByRole("status")).toHaveTextContent("Đã gửi");

    await click("Sai email?");
    const input = screen.getByLabelText("Email đúng của bạn");
    await userEvent.clear(input);
    await userEvent.type(input, "lan@test.com");
    await click("Lưu và gửi link");
    expect(resendVerification).toHaveBeenLastCalledWith("lan@test.com");
    expect(await screen.findByText("lan@test.com")).toBeInTheDocument();
  });

  it("email mới đã có người dùng -> báo lỗi, giữ ô nhập", async () => {
    useAuthStore.setState({ status: "authenticated", user: unverified });
    resendVerification.mockRejectedValue(apiError(409, { message: "Email đã được sử dụng" }));
    render(<VerifyEmailNotice />);
    await click("Sai email?");
    await click("Lưu và gửi link");
    expect(await screen.findByText("Email đã được sử dụng")).toBeInTheDocument();
    expect(screen.getByLabelText("Email đúng của bạn")).toBeInTheDocument();
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as shop from "@/services/shop.service";
import { apiError } from "../../helpers/catalog-mock";
import { ADDRESS } from "../../helpers/shop-mock";
import { useAuthStore } from "@/store/authStore";
import ProfileForm from "@/components/account/ProfileForm";
import AddressBook, { MAX_ADDRESSES } from "@/components/account/AddressBook";
import { normalizePhone, validateAddressForm, validateProfileForm } from "@/lib/validators";

vi.mock("@/services/shop.service", async () => (await import("../../helpers/shop-mock")).shopMock());

const user = { _id: "u1", name: "Hoa", email: "hoa@test.com", phone: "", role: "user" };
const saved = (id, overrides = {}) => ({ _id: id, ...ADDRESS, isDefault: false, ...overrides });

beforeEach(() => {
  useAuthStore.setState({ status: "authenticated", user });
  vi.spyOn(window, "confirm").mockReturnValue(true);
});

describe("validators (hồ sơ, địa chỉ)", () => {
  it("normalizePhone: chấp nhận khoảng trắng, dấu chấm, +84; chỉ đầu số di động", () => {
    expect(normalizePhone("0912 345 678")).toBe("0912345678");
    expect(normalizePhone("+84.987.654.321")).toBe("0987654321");
    expect(normalizePhone("0212345678")).toBeNull();
    expect(normalizePhone("")).toBeNull();
  });

  it("validateAddressForm / validateProfileForm", () => {
    expect(Object.keys(validateAddressForm({})).sort()).toEqual(["district", "fullName", "phone", "province", "street", "ward"]);
    expect(validateAddressForm({ ...ADDRESS })).toEqual({});
    expect(validateAddressForm({ ...ADDRESS, street: "x".repeat(201) }).street).toMatch(/Tối đa 200/);
    expect(validateProfileForm({ name: "A", phone: "" })).toEqual({});
    expect(validateProfileForm({ name: " ", phone: "123" })).toMatchObject({ name: expect.any(String), phone: expect.any(String) });
  });
});

describe("ProfileForm", () => {
  it("lưu họ tên + SĐT đã chuẩn hóa, cập nhật user trong store", async () => {
    vi.mocked(shop.updateProfile).mockResolvedValue({ ...user, name: "Hoa Nguyễn", phone: "0912345678" });
    render(<ProfileForm user={user} />);
    await userEvent.clear(screen.getByLabelText("Họ tên"));
    await userEvent.type(screen.getByLabelText("Họ tên"), " Hoa Nguyễn ");
    await userEvent.type(screen.getByLabelText("Số điện thoại"), "+84 912 345 678");
    await userEvent.click(screen.getByRole("button", { name: "Lưu thông tin" }));

    expect(shop.updateProfile).toHaveBeenCalledWith({ name: "Hoa Nguyễn", phone: "0912345678" });
    expect(await screen.findByRole("status")).toHaveTextContent("Đã lưu thông tin");
    expect(useAuthStore.getState().user.name).toBe("Hoa Nguyễn");
    expect(screen.getByLabelText("Số điện thoại")).toHaveValue("0912345678");
  });

  it("sai -> lỗi đúng ô, không gọi API; email chỉ xem", async () => {
    render(<ProfileForm user={user} />);
    expect(screen.getByLabelText("Email")).toBeDisabled();
    await userEvent.clear(screen.getByLabelText("Họ tên"));
    await userEvent.type(screen.getByLabelText("Số điện thoại"), "123");
    await userEvent.click(screen.getByRole("button", { name: "Lưu thông tin" }));
    expect(screen.getByText("Vui lòng nhập họ tên")).toBeInTheDocument();
    expect(screen.getByText(/Số điện thoại không hợp lệ/)).toBeInTheDocument();
    expect(shop.updateProfile).not.toHaveBeenCalled();
  });
});

describe("AddressBook", () => {
  const fillBook = async () => {
    await userEvent.type(screen.getByLabelText("Họ tên người nhận *"), "Công ty");
    await userEvent.type(screen.getByLabelText("Số điện thoại *"), "0387 654 321");
    await userEvent.type(screen.getByLabelText("Tỉnh / thành phố *"), "Hà Nội");
    await userEvent.type(screen.getByLabelText("Quận / huyện *"), "Cầu Giấy");
    await userEvent.type(screen.getByLabelText("Phường / xã *"), "Dịch Vọng");
    await userEvent.type(screen.getByLabelText("Số nhà, tên đường *"), "1 Xuân Thủy");
  };

  it("thêm địa chỉ (đặt làm mặc định), danh sách cập nhật theo server", async () => {
    vi.mocked(shop.listAddresses).mockResolvedValue([saved("a1", { isDefault: true })]);
    vi.mocked(shop.addAddress).mockResolvedValue({
      address: saved("a2"),
      addresses: [saved("a2", { fullName: "Công ty", isDefault: true }), saved("a1")],
    });
    render(<AddressBook />);
    await screen.findByTestId("address-item");
    await userEvent.click(screen.getByRole("button", { name: "+ Thêm địa chỉ mới" }));
    await fillBook();
    await userEvent.click(screen.getByLabelText("Đặt làm địa chỉ mặc định"));
    await userEvent.click(screen.getByRole("button", { name: "Lưu địa chỉ" }));

    expect(shop.addAddress).toHaveBeenCalledWith({
      fullName: "Công ty",
      phone: "0387654321",
      province: "Hà Nội",
      district: "Cầu Giấy",
      ward: "Dịch Vọng",
      street: "1 Xuân Thủy",
      isDefault: true,
    });
    await waitFor(() => expect(screen.getAllByTestId("address-item")).toHaveLength(2));
    expect(screen.getAllByTestId("address-item")[0]).toHaveTextContent(/Công ty.*Mặc định/);
  });

  it("sửa (điền sẵn), xóa (xác nhận), đặt mặc định", async () => {
    vi.mocked(shop.listAddresses).mockResolvedValue([saved("a1", { isDefault: true }), saved("a2", { fullName: "Mẹ" })]);
    vi.mocked(shop.updateAddress).mockResolvedValue({ address: saved("a2"), addresses: [saved("a1", { isDefault: true }), saved("a2", { fullName: "Mẹ yêu" })] });
    vi.mocked(shop.setDefaultAddress).mockResolvedValue([saved("a2", { fullName: "Mẹ yêu", isDefault: true }), saved("a1")]);
    vi.mocked(shop.deleteAddress).mockResolvedValue([saved("a2", { fullName: "Mẹ yêu", isDefault: true })]);
    render(<AddressBook />);

    await userEvent.click(await screen.findByRole("button", { name: "Sửa địa chỉ của Mẹ" }));
    expect(screen.getByLabelText("Họ tên người nhận *")).toHaveValue("Mẹ");
    await userEvent.type(screen.getByLabelText("Họ tên người nhận *"), " yêu");
    await userEvent.click(screen.getByRole("button", { name: "Lưu địa chỉ" }));
    expect(shop.updateAddress).toHaveBeenCalledWith("a2", expect.objectContaining({ fullName: "Mẹ yêu", isDefault: false }));

    const second = (await screen.findAllByTestId("address-item"))[1];
    await userEvent.click(within(second).getByRole("button", { name: "Đặt làm mặc định" }));
    expect(shop.setDefaultAddress).toHaveBeenCalledWith("a2");

    await userEvent.click(await screen.findByRole("button", { name: `Xóa địa chỉ của ${ADDRESS.fullName}` }));
    expect(window.confirm).toHaveBeenCalled();
    expect(shop.deleteAddress).toHaveBeenCalledWith("a1");
    await waitFor(() => expect(screen.getAllByTestId("address-item")).toHaveLength(1));
  });

  it("địa chỉ sai -> lỗi từng ô; lỗi server (sổ đầy) hiện thông báo", async () => {
    vi.mocked(shop.listAddresses).mockResolvedValue([]);
    vi.mocked(shop.addAddress).mockRejectedValue(apiError(409, { message: "Sổ địa chỉ tối đa 10 địa chỉ" }));
    render(<AddressBook />);
    expect(await screen.findByText("Chưa có địa chỉ nào.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "+ Thêm địa chỉ mới" }));
    await userEvent.click(screen.getByRole("button", { name: "Lưu địa chỉ" }));
    expect(screen.getByText("Vui lòng nhập họ tên người nhận")).toBeInTheDocument();
    expect(shop.addAddress).not.toHaveBeenCalled();

    await fillBook();
    await userEvent.click(screen.getByRole("button", { name: "Lưu địa chỉ" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Sổ địa chỉ tối đa 10 địa chỉ");
  });

  it(`đủ ${MAX_ADDRESSES} địa chỉ: ẩn nút thêm`, async () => {
    vi.mocked(shop.listAddresses).mockResolvedValue(Array.from({ length: MAX_ADDRESSES }, (_, i) => saved(`a${i}`)));
    render(<AddressBook />);
    expect(await screen.findByText(`Sổ địa chỉ đã đủ ${MAX_ADDRESSES} địa chỉ.`)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "+ Thêm địa chỉ mới" })).not.toBeInTheDocument();
  });
});

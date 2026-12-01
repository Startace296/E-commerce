import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as shop from "@/services/shop.service";
import { nav, resetNav } from "../../helpers/navigation-mock";
import { apiError } from "../../helpers/catalog-mock";
import { ADDRESS, cartOf, line, orderOf } from "../../helpers/shop-mock";
import { useCartStore } from "@/store/cartStore";
import CheckoutForm from "@/components/checkout/CheckoutForm";
import OrderSuccess from "@/components/orders/OrderSuccess";
import OrderList from "@/components/orders/OrderList";
import OrderDetail from "@/components/orders/OrderDetail";

vi.mock("next/navigation", async () => {
  const mod = await import("../../helpers/navigation-mock");
  return { ...mod.navigationMock(), useParams: () => ({ orderNumber: "DH261127ABCDEF" }) };
});
vi.mock("@/services/shop.service", async () => (await import("../../helpers/shop-mock")).shopMock());

const saved = (id, overrides = {}) => ({ _id: id, ...ADDRESS, isDefault: false, ...overrides });

beforeEach(() => {
  resetNav({ pathname: "/checkout" });
  useCartStore.setState({ count: 2 });
});

async function fillNewAddress() {
  await userEvent.type(screen.getByLabelText("Họ tên người nhận *"), "Trần Văn B");
  await userEvent.type(screen.getByLabelText("Số điện thoại *"), "+84 987 654 321");
  await userEvent.type(screen.getByLabelText("Tỉnh / thành phố *"), "Hà Nội");
  await userEvent.type(screen.getByLabelText("Quận / huyện *"), "Cầu Giấy");
  await userEvent.type(screen.getByLabelText("Phường / xã *"), "Dịch Vọng");
  await userEvent.type(screen.getByLabelText("Số nhà, tên đường *"), " 1 Xuân Thủy ");
}

describe("CheckoutForm", () => {
  it("có sổ địa chỉ: chọn sẵn địa chỉ mặc định, gửi addressId + ghi chú + COD + tổng tiền đang thấy", async () => {
    vi.mocked(shop.getCart).mockResolvedValue(cartOf([line()]));
    vi.mocked(shop.listAddresses).mockResolvedValue([saved("a1"), saved("a2", { fullName: "Mẹ", isDefault: true })]);
    vi.mocked(shop.placeOrder).mockResolvedValue({ order: orderOf() });
    render(<CheckoutForm />);

    expect(await screen.findByRole("radio", { name: /Mẹ/ })).toBeChecked();
    expect(screen.getByRole("radio", { name: /Thanh toán khi nhận hàng/ })).toBeChecked();
    await userEvent.type(screen.getByLabelText("Ghi chú cho đơn hàng"), "  Gọi trước khi giao ");
    await userEvent.click(screen.getByRole("button", { name: /^Đặt hàng/ }));

    expect(shop.placeOrder).toHaveBeenCalledWith({
      addressId: "a2",
      note: "Gọi trước khi giao",
      paymentMethod: "cod",
      expectedTotal: 380000,
    });
    await waitFor(() => expect(nav.router.replace).toHaveBeenCalledWith("/checkout/success?order=DH261127ABCDEF"));
    expect(useCartStore.getState().count).toBe(0);
  });

  it("chưa có sổ địa chỉ: nhập địa chỉ mới (chuẩn hóa SĐT, trim), mặc định lưu vào sổ", async () => {
    vi.mocked(shop.getCart).mockResolvedValue(cartOf([line()]));
    vi.mocked(shop.listAddresses).mockResolvedValue([]);
    vi.mocked(shop.placeOrder).mockResolvedValue({ order: orderOf() });
    render(<CheckoutForm />);
    await screen.findByLabelText("Họ tên người nhận *");
    await fillNewAddress();
    await userEvent.click(screen.getByRole("button", { name: /^Đặt hàng/ }));

    expect(shop.placeOrder).toHaveBeenCalledWith(
      expect.objectContaining({
        address: {
          fullName: "Trần Văn B",
          phone: "0987654321",
          province: "Hà Nội",
          district: "Cầu Giấy",
          ward: "Dịch Vọng",
          street: "1 Xuân Thủy",
        },
        saveAddress: true,
      })
    );
  });

  it("địa chỉ mới thiếu / sai -> báo lỗi từng ô, không gọi API", async () => {
    vi.mocked(shop.getCart).mockResolvedValue(cartOf([line()]));
    vi.mocked(shop.listAddresses).mockResolvedValue([]);
    render(<CheckoutForm />);
    await userEvent.type(await screen.findByLabelText("Số điện thoại *"), "12345");
    await userEvent.click(screen.getByRole("button", { name: /^Đặt hàng/ }));
    expect(screen.getByText("Vui lòng nhập họ tên người nhận")).toBeInTheDocument();
    expect(screen.getByText(/Số điện thoại không hợp lệ/)).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Vui lòng kiểm tra lại địa chỉ giao hàng");
    expect(shop.placeOrder).not.toHaveBeenCalled();
  });

  it("server báo hết hàng / giá đổi (409): hiện thông báo, tải lại giỏ, không chuyển trang", async () => {
    vi.mocked(shop.getCart)
      .mockResolvedValueOnce(cartOf([line()]))
      .mockResolvedValueOnce(cartOf([line({ price: 200000, lineTotal: 400000 })]));
    vi.mocked(shop.listAddresses).mockResolvedValue([saved("a1", { isDefault: true })]);
    vi.mocked(shop.placeOrder).mockRejectedValue(
      apiError(409, { message: "Giá sản phẩm vừa thay đổi, tổng tiền mới là 400.000 ₫." })
    );
    render(<CheckoutForm />);
    await userEvent.click(await screen.findByRole("button", { name: /^Đặt hàng/ }));

    expect(await screen.findByRole("alert")).toHaveTextContent("tổng tiền mới là 400.000");
    await waitFor(() => expect(screen.getByRole("button", { name: /^Đặt hàng/ })).toHaveTextContent("430.000")); // 400k + 30k phí giao
    expect(nav.router.replace).not.toHaveBeenCalled();
  });

  it("lỗi địa chỉ từ server (address.phone) hiện đúng ô", async () => {
    vi.mocked(shop.getCart).mockResolvedValue(cartOf([line()]));
    vi.mocked(shop.listAddresses).mockResolvedValue([]);
    vi.mocked(shop.placeOrder).mockRejectedValue(
      apiError(400, { message: "Dữ liệu không hợp lệ", errors: { "address.phone": "Số điện thoại không hợp lệ (server)" } })
    );
    render(<CheckoutForm />);
    await screen.findByLabelText("Họ tên người nhận *");
    await fillNewAddress();
    await userEvent.click(screen.getByRole("button", { name: /^Đặt hàng/ }));
    expect(await screen.findByText("Số điện thoại không hợp lệ (server)")).toBeInTheDocument();
  });

  it("giỏ trống / có món không đặt được -> không hiện form, dẫn về đúng chỗ", async () => {
    vi.mocked(shop.listAddresses).mockResolvedValue([]);
    vi.mocked(shop.getCart).mockResolvedValue(cartOf([]));
    const { unmount } = render(<CheckoutForm />);
    expect(await screen.findByText("Giỏ hàng của bạn đang trống")).toBeInTheDocument();
    unmount();

    vi.mocked(shop.getCart).mockResolvedValue(cartOf([line({ status: "out_of_stock", lineTotal: 0 })]));
    render(<CheckoutForm />);
    expect(await screen.findByRole("link", { name: "Quay lại giỏ hàng" })).toHaveAttribute("href", "/cart");
    expect(screen.queryByRole("button", { name: /^Đặt hàng/ })).not.toBeInTheDocument();
  });
});

describe("OrderSuccess", () => {
  it("đọc mã đơn trên URL, lấy đơn từ server, hiện mã + tổng + link chi tiết", async () => {
    resetNav({ pathname: "/checkout/success", search: "order=DH261127ABCDEF" });
    vi.mocked(shop.getOrder).mockResolvedValue(orderOf());
    render(<OrderSuccess />);
    expect(await screen.findByRole("heading", { name: "Đặt hàng thành công!" })).toBeInTheDocument();
    expect(shop.getOrder).toHaveBeenCalledWith("DH261127ABCDEF");
    expect(screen.getByTestId("order-number")).toHaveTextContent("DH261127ABCDEF");
    expect(screen.getByText("380.000 ₫")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Xem chi tiết đơn hàng" })).toHaveAttribute("href", "/orders/DH261127ABCDEF");
  });

  it("thiếu mã / mã không phải của mình -> báo lỗi", async () => {
    resetNav({ pathname: "/checkout/success", search: "order=DHXXX" });
    vi.mocked(shop.getOrder).mockRejectedValue(apiError(404, { message: "Không tìm thấy đơn hàng" }));
    render(<OrderSuccess />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Không tìm thấy đơn hàng");
  });
});

describe("OrderList", () => {
  const row = (n, status = "pending") => ({
    _id: `o${n}`,
    orderNumber: `DH26112700000${n}`,
    status,
    total: 100000 * n,
    createdAt: "2026-11-27T10:00:00Z",
    itemCount: n,
    preview: [{ name: `SP ${n}`, variantName: "50ml", image: null, quantity: 1 }],
    moreItems: 0,
  });

  it("danh sách đơn có trạng thái, tổng tiền, link chi tiết; 'Xem thêm' tải trang tiếp", async () => {
    vi.mocked(shop.listOrders)
      .mockResolvedValueOnce({ items: [row(1), row(2, "cancelled")], page: 1, totalPages: 2 })
      .mockResolvedValueOnce({ items: [row(3, "delivered")], page: 2, totalPages: 2 });
    render(<OrderList />);
    const rows = await screen.findAllByTestId("order-row");
    expect(rows[0]).toHaveAttribute("href", "/orders/DH261127000001");
    expect(within(rows[1]).getByTestId("order-status")).toHaveTextContent("Đã hủy");

    await userEvent.click(screen.getByRole("button", { name: "Xem thêm đơn hàng" }));
    await waitFor(() => expect(screen.getAllByTestId("order-row")).toHaveLength(3));
    expect(shop.listOrders).toHaveBeenLastCalledWith({ page: 2, limit: 10 });
    expect(screen.queryByRole("button", { name: "Xem thêm đơn hàng" })).not.toBeInTheDocument();
  });

  it("chưa có đơn", async () => {
    vi.mocked(shop.listOrders).mockResolvedValue({ items: [], page: 1, totalPages: 0 });
    render(<OrderList />);
    expect(await screen.findByText("Bạn chưa có đơn hàng nào")).toBeInTheDocument();
  });
});

describe("OrderDetail", () => {
  it("hiện sản phẩm (giá lúc mua), địa chỉ, ghi chú, lịch sử; hủy đơn kèm lý do", async () => {
    vi.mocked(shop.getOrder).mockResolvedValue(orderOf());
    vi.mocked(shop.cancelOrder).mockResolvedValue(
      orderOf({
        status: "cancelled",
        cancelReason: "Đặt nhầm",
        statusHistory: [...orderOf().statusHistory, { status: "cancelled", at: "2026-11-27T11:00:00Z", note: "Đặt nhầm" }],
      })
    );
    render(<OrderDetail />);
    expect(await screen.findByTestId("order-item")).toHaveTextContent("175.000 ₫ × 2");
    expect(screen.getByTestId("order-total")).toHaveTextContent("380.000");
    expect(screen.getByText(/123 Nguyễn Đình Chiểu/)).toBeInTheDocument();
    expect(screen.getByText("Giao giờ hành chính")).toBeInTheDocument();
    expect(screen.getByTestId("order-status")).toHaveTextContent("Chờ xác nhận");

    await userEvent.click(screen.getByRole("button", { name: "Hủy đơn hàng" }));
    await userEvent.type(screen.getByLabelText("Lý do hủy (không bắt buộc)"), " Đặt nhầm ");
    await userEvent.click(screen.getByRole("button", { name: "Xác nhận hủy đơn" }));

    expect(shop.cancelOrder).toHaveBeenCalledWith("DH261127ABCDEF", "Đặt nhầm");
    expect(await screen.findByRole("status")).toHaveTextContent("Đã hủy đơn hàng.");
    expect(screen.getByTestId("order-status")).toHaveTextContent("Đã hủy");
    expect(screen.queryByRole("button", { name: "Hủy đơn hàng" })).not.toBeInTheDocument();
  });

  it("đơn đã xác nhận: không có nút hủy", async () => {
    vi.mocked(shop.getOrder).mockResolvedValue(orderOf({ status: "confirmed" }));
    render(<OrderDetail />);
    await screen.findByTestId("order-item");
    expect(screen.queryByRole("button", { name: "Hủy đơn hàng" })).not.toBeInTheDocument();
  });

  it("hủy thất bại (shop vừa xác nhận) -> báo lỗi và tải lại đơn", async () => {
    vi.mocked(shop.getOrder)
      .mockResolvedValueOnce(orderOf())
      .mockResolvedValueOnce(orderOf({ status: "confirmed" }));
    vi.mocked(shop.cancelOrder).mockRejectedValue(apiError(409, { message: 'Không thể hủy đơn đang ở trạng thái "Đã xác nhận"' }));
    render(<OrderDetail />);
    await userEvent.click(await screen.findByRole("button", { name: "Hủy đơn hàng" }));
    await userEvent.click(screen.getByRole("button", { name: "Xác nhận hủy đơn" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Không thể hủy đơn");
    await waitFor(() => expect(screen.getByTestId("order-status")).toHaveTextContent("Đã xác nhận"));
  });

  it("đơn không tồn tại / của người khác -> báo lỗi", async () => {
    vi.mocked(shop.getOrder).mockRejectedValue(apiError(404, { message: "Không tìm thấy đơn hàng" }));
    render(<OrderDetail />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Không tìm thấy đơn hàng");
  });
});

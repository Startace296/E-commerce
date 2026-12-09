import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as shop from "@/services/shop.service";
import * as redirect from "@/lib/redirect";
import { nav, resetNav } from "../../helpers/navigation-mock";
import { apiError } from "../../helpers/catalog-mock";
import { ADDRESS, cartOf, line, orderOf } from "../../helpers/shop-mock";
import { useCartStore } from "@/store/cartStore";
import CheckoutForm from "@/components/checkout/CheckoutForm";
import MomoReturn from "@/components/checkout/MomoReturn";
import OrderDetail from "@/components/orders/OrderDetail";
import { awaitingPayment } from "@/lib/orders";

vi.mock("next/navigation", async () => {
  const mod = await import("../../helpers/navigation-mock");
  return { ...mod.navigationMock(), useParams: () => ({ orderNumber: "DH261127ABCDEF" }) };
});
vi.mock("@/services/shop.service", async () => (await import("../../helpers/shop-mock")).shopMock());
vi.mock("@/lib/redirect", async (importOriginal) => ({ ...(await importOriginal()), goToPayment: vi.fn(() => true) }));

const BOTH = [
  { key: "cod", label: "COD", enabled: true },
  { key: "momo", label: "MoMo", enabled: true },
];
const future = () => new Date(Date.now() + 20 * 60 * 1000).toISOString();

beforeEach(() => {
  resetNav({ pathname: "/checkout" });
  useCartStore.setState({ count: 2 });
  vi.mocked(shop.getCart).mockResolvedValue(cartOf([line()])); // 350k + 30k ship
  vi.mocked(shop.listAddresses).mockResolvedValue([{ _id: "a1", ...ADDRESS, isDefault: true }]);
  vi.mocked(shop.getPaymentMethods).mockResolvedValue(BOTH);
});

describe("Kiểm tra địa chỉ thanh toán", () => {
  it("chỉ chuyển tới https://*.momo.vn", async () => {
    const { isPaymentUrl } = await vi.importActual("@/lib/redirect");
    expect(isPaymentUrl("https://test-payment.momo.vn/v2/gateway/pay?t=abc")).toBe(true);
    expect(isPaymentUrl("https://payment.momo.vn/x")).toBe(true);
    expect(isPaymentUrl("http://test-payment.momo.vn/x")).toBe(false);
    expect(isPaymentUrl("https://momo.vn.evil.com/x")).toBe(false);
    expect(isPaymentUrl("javascript:alert(1)")).toBe(false);
    expect(isPaymentUrl("/orders")).toBe(false);
  });

  it("đơn chờ thanh toán: MoMo, còn chờ xác nhận, chưa trả, chưa quá hạn", () => {
    const o = { paymentMethod: "momo", status: "pending", payment: { status: "unpaid", expiresAt: future() } };
    expect(awaitingPayment(o)).toBe(true);
    expect(awaitingPayment({ ...o, paymentMethod: "cod" })).toBe(false);
    expect(awaitingPayment({ ...o, payment: { status: "paid" } })).toBe(false);
    expect(awaitingPayment({ ...o, payment: { status: "unpaid", expiresAt: "2020-01-01T00:00:00Z" } })).toBe(false);
  });
});

describe("Trang thanh toán: MoMo", () => {
  it("chọn MoMo -> nút đổi thành 'Thanh toán với MoMo', đặt hàng rồi chuyển sang trang MoMo", async () => {
    vi.mocked(shop.placeOrder).mockResolvedValue({ order: orderOf({ paymentMethod: "momo" }), payUrl: "https://test-payment.momo.vn/pay/1" });
    render(<CheckoutForm />);
    await userEvent.click(await screen.findByRole("radio", { name: /Ví MoMo/ }));
    expect(screen.getByText(/giữ 30 phút/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Thanh toán với MoMo · 380\.000/ }));

    expect(shop.placeOrder).toHaveBeenCalledWith(expect.objectContaining({ paymentMethod: "momo", expectedTotal: 380000 }));
    await waitFor(() => expect(redirect.goToPayment).toHaveBeenCalledWith("https://test-payment.momo.vn/pay/1"));
    expect(nav.router.replace).not.toHaveBeenCalled();
    expect(useCartStore.getState().count).toBe(0);
  });

  it("đơn tạo được nhưng không mở được MoMo -> về trang đơn để thanh toán lại", async () => {
    vi.mocked(shop.placeOrder).mockResolvedValue({ order: orderOf({ paymentMethod: "momo" }), payUrl: null, paymentError: "Hệ thống bận" });
    render(<CheckoutForm />);
    await userEvent.click(await screen.findByRole("radio", { name: /Ví MoMo/ }));
    await userEvent.click(screen.getByRole("button", { name: /Thanh toán với MoMo/ }));
    await waitFor(() => expect(nav.router.replace).toHaveBeenCalledWith("/orders/DH261127ABCDEF?payment=failed"));
  });

  it("server chưa bật MoMo -> chỉ hiện COD", async () => {
    vi.mocked(shop.getPaymentMethods).mockResolvedValue([BOTH[0], { ...BOTH[1], enabled: false }]);
    render(<CheckoutForm />);
    await screen.findByRole("radio", { name: /Thanh toán khi nhận hàng/ });
    await waitFor(() => expect(shop.getPaymentMethods).toHaveBeenCalled());
    expect(screen.queryByRole("radio", { name: /Ví MoMo/ })).not.toBeInTheDocument();
  });
});

describe("Trang thanh toán: mã giảm giá", () => {
  it("áp mã: server tính số giảm, tổng tiền giảm theo, gửi mã kèm đơn; bỏ mã thì về như cũ", async () => {
    vi.mocked(shop.checkCoupon).mockResolvedValue({ coupon: { code: "GIAM10", description: "Giảm 10% đơn đầu" }, discount: 35000 });
    vi.mocked(shop.placeOrder).mockResolvedValue({ order: orderOf() });
    render(<CheckoutForm />);
    await userEvent.type(await screen.findByLabelText("Mã giảm giá"), "giam10");
    expect(screen.getByLabelText("Mã giảm giá")).toHaveValue("GIAM10");
    await userEvent.click(screen.getByRole("button", { name: "Áp dụng" }));

    expect(shop.checkCoupon).toHaveBeenCalledWith("GIAM10");
    expect(await screen.findByTestId("applied-coupon")).toHaveTextContent("GIAM10");
    expect(screen.getByText(/Giảm 35\.000 ₫ · Giảm 10% đơn đầu/)).toBeInTheDocument();
    expect(screen.getByTestId("discount")).toHaveTextContent("-35.000");
    expect(screen.getByTestId("total")).toHaveTextContent("345.000");

    await userEvent.click(screen.getByRole("button", { name: /^Đặt hàng · 345\.000/ }));
    expect(shop.placeOrder).toHaveBeenCalledWith(expect.objectContaining({ couponCode: "GIAM10", expectedTotal: 345000 }));
  });

  it("mã sai: hiện lý do từ server, tổng tiền không đổi; Enter cũng áp mã; bỏ mã", async () => {
    vi.mocked(shop.checkCoupon)
      .mockRejectedValueOnce(apiError(400, { message: "Mã giảm giá đã hết hạn" }))
      .mockResolvedValueOnce({ coupon: { code: "OK50", description: "" }, discount: 50000 });
    render(<CheckoutForm />);
    const input = await screen.findByLabelText("Mã giảm giá");
    await userEvent.type(input, "CU{Enter}");
    expect(await screen.findByText("Mã giảm giá đã hết hạn")).toBeInTheDocument();
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByTestId("total")).toHaveTextContent("380.000");

    await userEvent.clear(input);
    await userEvent.type(input, "OK50{Enter}");
    expect(await screen.findByTestId("discount")).toHaveTextContent("-50.000");
    await userEvent.click(screen.getByRole("button", { name: "Bỏ mã" }));
    expect(screen.queryByTestId("discount")).not.toBeInTheDocument();
    expect(screen.getByTestId("total")).toHaveTextContent("380.000");
  });
});

describe("MoMo chuyển khách quay về", () => {
  beforeEach(() => resetNav({ pathname: "/checkout/momo-return", search: "partnerCode=MOMO&orderId=DH1-ABC&resultCode=0&signature=abc" }));

  it("gửi nguyên tham số cho server kiểm tra (1 lần), báo thành công kèm link đơn", async () => {
    vi.mocked(shop.confirmMomoReturn).mockResolvedValue({ orderNumber: "DH261127ABCDEF", paid: true, paymentStatus: "paid", orderStatus: "pending" });
    render(<MomoReturn />);
    expect(screen.getByRole("status")).toHaveTextContent("Đang xác nhận");
    expect(await screen.findByRole("heading", { name: "Thanh toán thành công!" })).toBeInTheDocument();
    expect(shop.confirmMomoReturn).toHaveBeenCalledTimes(1);
    expect(shop.confirmMomoReturn).toHaveBeenCalledWith({ partnerCode: "MOMO", orderId: "DH1-ABC", resultCode: "0", signature: "abc" });
    expect(screen.getByRole("link", { name: "Xem đơn hàng" })).toHaveAttribute("href", "/orders/DH261127ABCDEF");
  });

  it("khách hủy trên MoMo: báo lý do, dẫn về trang đơn để thanh toán lại", async () => {
    vi.mocked(shop.confirmMomoReturn).mockResolvedValue({
      orderNumber: "DH261127ABCDEF",
      paid: false,
      paymentStatus: "unpaid",
      orderStatus: "pending",
      message: "Người dùng từ chối giao dịch.",
    });
    render(<MomoReturn />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Chưa thanh toán được");
    expect(screen.getByText("Người dùng từ chối giao dịch.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /thanh toán lại/ })).toHaveAttribute("href", "/orders/DH261127ABCDEF");
  });

  it("chữ ký sai (URL bị sửa): không báo thành công", async () => {
    vi.mocked(shop.confirmMomoReturn).mockRejectedValue(apiError(400, { message: "Chữ ký MoMo không hợp lệ" }));
    render(<MomoReturn />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Không xác nhận được kết quả thanh toán");
    expect(screen.getByText("Chữ ký MoMo không hợp lệ")).toBeInTheDocument();
  });
});

describe("Trang đơn hàng: thanh toán và giảm giá", () => {
  beforeEach(() => resetNav({ pathname: "/orders/DH261127ABCDEF" }));
  const momoOrder = (payment) => orderOf({ paymentMethod: "momo", payment: { status: "unpaid", expiresAt: future(), lastError: "", ...payment } });

  it("đơn MoMo chưa thanh toán: hiện hạn + nút thanh toán; bấm -> tạo thanh toán mới, chuyển sang MoMo", async () => {
    vi.mocked(shop.getOrder).mockResolvedValue(momoOrder({ lastError: "Người dùng từ chối giao dịch." }));
    vi.mocked(shop.payOrder).mockResolvedValue({ payUrl: "https://test-payment.momo.vn/pay/2" });
    render(<OrderDetail />);
    const box = await screen.findByTestId("pay-now");
    expect(box).toHaveTextContent("Đơn hàng đang chờ thanh toán");
    expect(box).toHaveTextContent("Lần trước: Người dùng từ chối giao dịch.");
    expect(screen.getByTestId("payment-status")).toHaveTextContent("Chưa thanh toán");
    await userEvent.click(within(box).getByRole("button", { name: "Thanh toán với MoMo" }));
    expect(shop.payOrder).toHaveBeenCalledWith("DH261127ABCDEF");
    await waitFor(() => expect(redirect.goToPayment).toHaveBeenCalledWith("https://test-payment.momo.vn/pay/2"));
  });

  it("thanh toán lại lỗi (quá hạn) -> báo lỗi; vừa đặt mà chưa mở được MoMo -> nhắc bấm thanh toán", async () => {
    resetNav({ pathname: "/orders/DH261127ABCDEF", search: "payment=failed" });
    vi.mocked(shop.getOrder).mockResolvedValue(momoOrder());
    vi.mocked(shop.payOrder).mockRejectedValue(apiError(409, { message: "Đơn đã quá hạn thanh toán. Vui lòng đặt lại." }));
    render(<OrderDetail />);
    expect(await screen.findByText(/chưa mở được trang thanh toán MoMo/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Thanh toán với MoMo" }));
    expect(await screen.findByText("Đơn đã quá hạn thanh toán. Vui lòng đặt lại.")).toBeInTheDocument();
    expect(redirect.goToPayment).not.toHaveBeenCalled();
  });

  it("đã thanh toán / đã hoàn tiền: không có nút thanh toán; hiện dòng giảm giá; đơn đã giao có link đánh giá", async () => {
    vi.mocked(shop.getOrder).mockResolvedValue(
      orderOf({ paymentMethod: "momo", status: "delivered", payment: { status: "paid" }, discount: 38000, coupon: { code: "GIAM10" }, total: 342000 })
    );
    render(<OrderDetail />);
    expect(await screen.findByTestId("payment-status")).toHaveTextContent("Đã thanh toán");
    expect(screen.queryByTestId("pay-now")).not.toBeInTheDocument();
    expect(screen.getByTestId("order-discount")).toHaveTextContent("-38.000");
    expect(screen.getByText("Giảm giá (GIAM10)")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Đánh giá sản phẩm" })).toHaveAttribute("href", "/products/toner-bi-dao#reviews");
  });

  it("đơn đã hủy, đã hoàn tiền: báo tiền đã hoàn", async () => {
    vi.mocked(shop.getOrder).mockResolvedValue({ ...momoOrder({ status: "refunded" }), status: "cancelled", cancelReason: "Đổi ý" });
    render(<OrderDetail />);
    expect(await screen.findByText(/Tiền đã được hoàn/)).toBeInTheDocument();
    expect(screen.getByTestId("payment-status")).toHaveTextContent("Đã hoàn tiền");
    expect(screen.queryByTestId("pay-now")).not.toBeInTheDocument();
  });
});

describe("Trang thanh toán: mã có thể dùng", () => {
  const avail = (overrides) => ({ description: "", type: "fixed", value: 0, minSubtotal: 0, expiresAt: null, eligible: true, discount: 0, reason: "", ...overrides });

  it("liệt kê mã đang chạy; bấm Dùng là áp mã (server kiểm tra lại); mã chưa dùng được thì khóa nút và báo lý do", async () => {
    vi.mocked(shop.getAvailableCoupons).mockResolvedValue([
      avail({ code: "GIAM50K", discount: 50000, description: "Đơn đầu", expiresAt: "2026-12-31T16:59:00Z" }),
      avail({ code: "DONTO", eligible: false, reason: "Mua thêm 150.000 ₫ để dùng mã này" }),
    ]);
    vi.mocked(shop.checkCoupon).mockResolvedValue({ coupon: { code: "GIAM50K", description: "Đơn đầu" }, discount: 50000 });
    render(<CheckoutForm />);
    const cards = await screen.findAllByTestId("available-coupon");
    expect(cards[0]).toHaveTextContent("Giảm 50.000");
    expect(cards[0]).toHaveTextContent("HSD");
    expect(cards[1]).toHaveTextContent("Mua thêm 150.000");
    expect(within(cards[1]).getByRole("button", { name: "Dùng mã DONTO" })).toBeDisabled();

    await userEvent.click(within(cards[0]).getByRole("button", { name: "Dùng mã GIAM50K" }));
    expect(shop.checkCoupon).toHaveBeenCalledWith("GIAM50K");
    expect(await screen.findByTestId("applied-coupon")).toHaveTextContent("GIAM50K");
    expect(screen.getByTestId("total")).toHaveTextContent("330.000");
    expect(within(screen.getAllByTestId("available-coupon")[0]).getByText("Đang dùng")).toBeInTheDocument();
  });

  it("không có mã công khai / lỗi tải danh sách -> không hiện mục này, vẫn gõ mã được", async () => {
    vi.mocked(shop.getAvailableCoupons).mockRejectedValue(new Error("x"));
    render(<CheckoutForm />);
    expect(await screen.findByLabelText("Mã giảm giá")).toBeInTheDocument();
    await waitFor(() => expect(shop.getAvailableCoupons).toHaveBeenCalled());
    expect(screen.queryByText("Mã có thể dùng")).not.toBeInTheDocument();
  });
});

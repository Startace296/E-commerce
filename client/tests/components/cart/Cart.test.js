import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as shop from "@/services/shop.service";
import { nav, resetNav } from "../../helpers/navigation-mock";
import { apiError } from "../../helpers/catalog-mock";
import { cartOf, line } from "../../helpers/shop-mock";
import { useAuthStore } from "@/store/authStore";
import { useCartStore } from "@/store/cartStore";
import AddToCart from "@/components/cart/AddToCart";
import QuantityStepper from "@/components/cart/QuantityStepper";
import CartView from "@/components/cart/CartView";
import CartSync from "@/components/cart/CartSync";
import Header from "@/components/layout/Header";

vi.mock("next/navigation", async () => (await import("../../helpers/navigation-mock")).navigationMock());
vi.mock("next/form", () => ({ default: ({ children, ...props }) => <form {...props}>{children}</form> }));
vi.mock("@/services/shop.service", async () => (await import("../../helpers/shop-mock")).shopMock());
vi.mock("@/services/auth.service", () => ({ logout: vi.fn() }));

const product = { _id: "p1", slug: "toner-bi-dao", name: "Toner bí đao" };
const variant = { _id: "v1", name: "140ml", stock: 3, price: 175000 };

beforeEach(() => {
  resetNav({ pathname: "/products/toner-bi-dao" });
  useAuthStore.setState({ status: "authenticated", user: { _id: "u1", name: "Hoa", role: "user" } });
  useCartStore.setState({ count: 0 });
});

describe("QuantityStepper", () => {
  it("nút -/+ đổi ngay, không vượt [min, max]", async () => {
    const onChange = vi.fn();
    const { rerender } = render(<QuantityStepper value={1} onChange={onChange} max={3} />);
    expect(screen.getByRole("button", { name: "Giảm số lượng" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Tăng số lượng" }));
    expect(onChange).toHaveBeenLastCalledWith(2);
    rerender(<QuantityStepper value={3} onChange={onChange} max={3} />);
    expect(screen.getByRole("button", { name: "Tăng số lượng" })).toBeDisabled();
  });

  it("gõ trực tiếp: chỉ báo khi rời ô / Enter, kéo về khoảng hợp lệ (không gọi theo từng phím)", async () => {
    const onChange = vi.fn();
    render(<QuantityStepper value={1} onChange={onChange} max={50} label="Số lượng Toner Cocoon" />);
    const input = screen.getByLabelText("Số lượng Toner Cocoon");
    await userEvent.clear(input);
    await userEvent.type(input, "12");
    expect(onChange).not.toHaveBeenCalled();
    await userEvent.keyboard("{Enter}");
    expect(onChange).toHaveBeenCalledWith(12);
    expect(onChange).toHaveBeenCalledTimes(1);

    await userEvent.clear(input);
    await userEvent.type(input, "999");
    await userEvent.tab();
    expect(onChange).toHaveBeenLastCalledWith(50);
    // Nhãn nút giữ nguyên chữ hoa của tên sản phẩm
    expect(screen.getByRole("button", { name: "Tăng số lượng Toner Cocoon" })).toBeInTheDocument();
  });
});

describe("AddToCart", () => {
  it("thêm vào giỏ: gửi đúng biến thể + số lượng, cập nhật badge, có link xem giỏ", async () => {
    vi.mocked(shop.addToCart).mockResolvedValue(cartOf([line({ quantity: 2 })]));
    render(<AddToCart product={product} variant={variant} />);
    await userEvent.click(screen.getByRole("button", { name: "Tăng số lượng" }));
    await userEvent.click(screen.getByRole("button", { name: "Thêm vào giỏ hàng" }));

    expect(shop.addToCart).toHaveBeenCalledWith({ productId: "p1", variantId: "v1", quantity: 2 });
    expect(await screen.findByRole("status")).toHaveTextContent("Đã thêm 2 sản phẩm vào giỏ hàng");
    expect(screen.getByRole("link", { name: "Xem giỏ hàng" })).toHaveAttribute("href", "/cart");
    expect(useCartStore.getState().count).toBe(2);
  });

  it("chưa đăng nhập: lưu vào giỏ ở trình duyệt (cộng dồn, không vượt tồn kho), cập nhật badge, không gọi API", async () => {
    useAuthStore.setState({ status: "unauthenticated", user: null });
    render(<AddToCart product={product} variant={variant} />);
    await userEvent.click(screen.getByRole("button", { name: "Tăng số lượng" }));
    await userEvent.click(screen.getByRole("button", { name: "Thêm vào giỏ hàng" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Đã thêm 2 sản phẩm vào giỏ hàng");
    expect(JSON.parse(localStorage.getItem("guestCart"))).toEqual([{ productId: "p1", variantId: "v1", quantity: 2 }]);
    expect(useCartStore.getState().count).toBe(2);
    expect(shop.addToCart).not.toHaveBeenCalled();

    // tồn kho 3, giỏ đã có 2 -> thêm 2 nữa bị chặn
    await userEvent.click(screen.getByRole("button", { name: "Thêm vào giỏ hàng" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Chỉ còn 3 sản phẩm (giỏ hàng đã có 2)");
    expect(JSON.parse(localStorage.getItem("guestCart"))[0].quantity).toBe(2);
  });

  it("server báo không đủ hàng -> hiện lỗi; số lượng tối đa = tồn kho; hết hàng -> nút khóa", async () => {
    vi.mocked(shop.addToCart).mockRejectedValue(apiError(409, { message: "Chỉ còn 3 sản phẩm (giỏ hàng đã có 3)" }));
    const { rerender } = render(<AddToCart product={product} variant={variant} />);
    await userEvent.click(screen.getByRole("button", { name: "Tăng số lượng" }));
    await userEvent.click(screen.getByRole("button", { name: "Tăng số lượng" }));
    expect(screen.getByRole("button", { name: "Tăng số lượng" })).toBeDisabled(); // 3 = tồn kho
    await userEvent.click(screen.getByRole("button", { name: "Thêm vào giỏ hàng" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Chỉ còn 3 sản phẩm (giỏ hàng đã có 3)");

    rerender(<AddToCart product={product} variant={{ ...variant, stock: 0 }} />);
    expect(screen.getByRole("button", { name: "Hết hàng" })).toBeDisabled();
  });
});

describe("Header: badge giỏ hàng", () => {
  it("hiện tổng số lượng; 0 thì ẩn; trên 99 hiện 99+", () => {
    const { rerender } = render(<Header />);
    expect(screen.queryByTestId("cart-badge")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Giỏ hàng" })).toHaveAttribute("href", "/cart");

    act(() => useCartStore.setState({ count: 4 }));
    rerender(<Header />);
    expect(screen.getByTestId("cart-badge")).toHaveTextContent("4");
    expect(screen.getByRole("link", { name: "Giỏ hàng (4 sản phẩm)" })).toBeInTheDocument();

    act(() => useCartStore.setState({ count: 120 }));
    expect(screen.getByTestId("cart-badge")).toHaveTextContent("99+");
  });
});

describe("CartSync", () => {
  it("đăng nhập -> lấy số lượng giỏ; đăng xuất -> về 0", async () => {
    vi.mocked(shop.getCart).mockResolvedValue(cartOf([line({ quantity: 3 })]));
    render(<CartSync />);
    await waitFor(() => expect(useCartStore.getState().count).toBe(3));
    act(() => useAuthStore.getState().clearUser());
    await waitFor(() => expect(useCartStore.getState().count).toBe(0));
  });

  it("chưa đăng nhập -> không gọi API giỏ hàng", () => {
    useAuthStore.setState({ status: "unauthenticated", user: null });
    render(<CartSync />);
    expect(shop.getCart).not.toHaveBeenCalled();
  });
});

describe("CartView", () => {
  it("hiện từng dòng, tạm tính, phí giao, gợi ý miễn phí giao hàng; nút đặt hàng dẫn tới /checkout", async () => {
    vi.mocked(shop.getCart).mockResolvedValue(cartOf([line()]));
    render(<CartView />);
    expect(await screen.findByTestId("cart-line")).toHaveTextContent("Toner bí đao");
    expect(screen.getByTestId("subtotal")).toHaveTextContent("350.000");
    expect(screen.getByTestId("shipping-fee")).toHaveTextContent("30.000");
    expect(screen.getByTestId("total")).toHaveTextContent("380.000");
    expect(screen.getByText(/Mua thêm 150\.000/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Tiến hành đặt hàng" })).toHaveAttribute("href", "/checkout");
    expect(useCartStore.getState().count).toBe(2);
  });

  it("sửa số lượng / xóa: gọi API, cập nhật giỏ và badge", async () => {
    vi.mocked(shop.getCart).mockResolvedValue(cartOf([line()]));
    vi.mocked(shop.updateCartItem).mockResolvedValue(cartOf([line({ quantity: 3, lineTotal: 525000 })]));
    vi.mocked(shop.removeCartItem).mockResolvedValue(cartOf([]));
    render(<CartView />);
    await userEvent.click(await screen.findByRole("button", { name: "Tăng số lượng Toner bí đao" }));
    expect(shop.updateCartItem).toHaveBeenCalledWith("line1", 3);
    await waitFor(() => expect(screen.getByTestId("shipping-fee")).toHaveTextContent("Miễn phí"));
    expect(useCartStore.getState().count).toBe(3);

    await userEvent.click(screen.getByRole("button", { name: "Xóa Toner bí đao khỏi giỏ" }));
    expect(await screen.findByText("Giỏ hàng của bạn đang trống")).toBeInTheDocument();
    expect(useCartStore.getState().count).toBe(0);
  });

  it("dòng hết hàng / không đủ / ngừng bán: hiện cảnh báo, khóa nút đặt hàng", async () => {
    vi.mocked(shop.getCart).mockResolvedValue(
      cartOf([
        line({ _id: "a", status: "insufficient", message: "Chỉ còn 1 sản phẩm", lineTotal: 0 }),
        line({ _id: "b", name: "Serum", status: "unavailable", message: "Sản phẩm đã ngừng bán", slug: null, price: undefined, lineTotal: 0 }),
      ])
    );
    render(<CartView />);
    const lines = await screen.findAllByTestId("cart-line");
    expect(within(lines[0]).getByRole("alert")).toHaveTextContent("Chỉ còn 1 sản phẩm");
    expect(within(lines[1]).getByRole("alert")).toHaveTextContent("ngừng bán");
    expect(within(lines[1]).queryByRole("button", { name: /Tăng/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Tiến hành đặt hàng" })).toBeDisabled();
    expect(screen.queryByRole("link", { name: "Tiến hành đặt hàng" })).not.toBeInTheDocument();
  });

  it("lỗi khi sửa số lượng -> hiện thông báo của server", async () => {
    vi.mocked(shop.getCart).mockResolvedValue(cartOf([line()]));
    vi.mocked(shop.updateCartItem).mockRejectedValue(apiError(409, { message: "Chỉ còn 2 sản phẩm" }));
    render(<CartView />);
    await userEvent.click(await screen.findByRole("button", { name: "Tăng số lượng Toner bí đao" }));
    expect(await screen.findByText("Chỉ còn 2 sản phẩm")).toBeInTheDocument();
  });

  it("giỏ trống", async () => {
    vi.mocked(shop.getCart).mockResolvedValue(cartOf([]));
    render(<CartView />);
    expect(await screen.findByText("Giỏ hàng của bạn đang trống")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Tiếp tục mua sắm" })).toHaveAttribute("href", "/products");
  });
});

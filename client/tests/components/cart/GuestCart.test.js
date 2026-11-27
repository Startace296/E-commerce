import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as shop from "@/services/shop.service";
import { cartOf, line } from "../../helpers/shop-mock";
import { useAuthStore } from "@/store/authStore";
import { useCartStore } from "@/store/cartStore";
import { guestCart, mergeGuestCartOnce, waitForGuestMerge } from "@/lib/guestCart";
import CartSync from "@/components/cart/CartSync";
import CartView from "@/components/cart/CartView";

vi.mock("next/navigation", async () => (await import("../../helpers/navigation-mock")).navigationMock());
vi.mock("@/services/shop.service", async () => {
  const base = (await import("../../helpers/shop-mock")).shopMock();
  return { ...base, previewCart: vi.fn(), mergeCart: vi.fn() };
});

const item = (variantId, quantity = 1) => ({ productId: `p-${variantId}`, variantId, quantity });

beforeEach(() => {
  useAuthStore.setState({ status: "unauthenticated", user: null });
  useCartStore.setState({ count: 0, mergeNotes: [] });
});

describe("guestCart (localStorage)", () => {
  it("thêm cộng dồn, sửa, xóa, đếm; không vượt tồn kho / 99", () => {
    expect(guestCart.add(item("v1", 2), { stock: 5 }).error).toBeUndefined();
    guestCart.add(item("v1", 1), { stock: 5 });
    guestCart.add(item("v2", 1));
    expect(guestCart.items()).toEqual([item("v1", 3), item("v2", 1)]);
    expect(guestCart.count()).toBe(4);
    expect(guestCart.add(item("v1", 3), { stock: 5 }).error).toBe("Chỉ còn 5 sản phẩm (giỏ hàng đã có 3)");
    expect(guestCart.add(item("v3", 100)).error).toMatch(/Tối đa 99/);

    guestCart.setQuantity("v1", 200);
    expect(guestCart.quantityOf("v1")).toBe(99);
    guestCart.remove("v1");
    expect(guestCart.items()).toEqual([item("v2", 1)]);
    guestCart.clear();
    expect(localStorage.getItem("guestCart")).toBeNull();
  });

  it("dữ liệu hỏng trong localStorage -> coi như giỏ trống, bỏ dòng sai", () => {
    localStorage.setItem("guestCart", "{không phải json");
    expect(guestCart.items()).toEqual([]);
    localStorage.setItem("guestCart", JSON.stringify([item("v1", 2), { productId: 1 }, item("v2", -1)]));
    expect(guestCart.items()).toEqual([item("v1", 2)]);
  });
});

describe("Gộp giỏ khi đăng nhập", () => {
  it("chỉ gộp MỘT lần dù gọi nhiều lần cùng lúc (StrictMode), xóa giỏ trình duyệt, lưu thông báo", async () => {
    guestCart.add(item("v1", 2));
    let resolve;
    vi.mocked(shop.mergeCart).mockReturnValue(new Promise((r) => (resolve = r)));
    const a = mergeGuestCartOnce();
    const b = mergeGuestCartOnce();
    expect(b).toBe(a);
    expect(shop.mergeCart).toHaveBeenCalledTimes(1);
    expect(shop.mergeCart).toHaveBeenCalledWith([item("v1", 2)]);
    expect(guestCart.items()).toEqual([]); // xóa ngay, không gộp lại lần 2
    resolve({ cart: cartOf([line()]), notes: ["Toner chỉ còn 1 sản phẩm"] });
    expect(await a).toMatchObject({ count: 2 });
    expect(useCartStore.getState().mergeNotes).toEqual(["Toner chỉ còn 1 sản phẩm"]);
    expect(mergeGuestCartOnce()).toBeNull(); // giỏ trình duyệt trống
  });

  it("gộp lỗi -> trả lại giỏ trình duyệt", async () => {
    guestCart.add(item("v1", 2));
    vi.mocked(shop.mergeCart).mockRejectedValue(new Error("Network Error"));
    await expect(mergeGuestCartOnce()).rejects.toThrow();
    expect(guestCart.items()).toEqual([item("v1", 2)]);
    expect(await waitForGuestMerge()).toBeNull();
  });

  it("CartSync: chưa đăng nhập đếm giỏ trình duyệt; đăng nhập thì gộp rồi cập nhật badge", async () => {
    guestCart.add(item("v1", 3));
    vi.mocked(shop.mergeCart).mockResolvedValue({ cart: cartOf([line({ quantity: 5 })]), notes: [] });
    render(<CartSync />);
    await waitFor(() => expect(useCartStore.getState().count).toBe(3));

    act(() => useAuthStore.setState({ status: "authenticated", user: { _id: "u1", name: "Hoa" } }));
    await waitFor(() => expect(useCartStore.getState().count).toBe(5));
    expect(shop.mergeCart).toHaveBeenCalledTimes(1);
    expect(shop.getCart).not.toHaveBeenCalled();
  });
});

describe("CartView khi chưa đăng nhập", () => {
  it("hỏi server giá / tồn kho cho giỏ trình duyệt; đặt hàng thì sang đăng nhập rồi về /checkout", async () => {
    guestCart.add({ productId: "p1", variantId: "v1", quantity: 2 });
    vi.mocked(shop.previewCart).mockResolvedValue(cartOf([line({ _id: "v1", variantId: "v1" })]));
    render(<CartView />);
    expect(await screen.findByTestId("cart-line")).toHaveTextContent("Toner bí đao");
    expect(shop.previewCart).toHaveBeenCalledWith([{ productId: "p1", variantId: "v1", quantity: 2 }]);
    expect(screen.getByRole("link", { name: "Đăng nhập để đặt hàng" })).toHaveAttribute("href", "/login?redirect=%2Fcheckout");
    expect(screen.queryByRole("link", { name: "Tiến hành đặt hàng" })).not.toBeInTheDocument();
    expect(shop.getCart).not.toHaveBeenCalled();
  });

  it("sửa / xóa: đổi giỏ trình duyệt rồi hỏi lại server, cập nhật badge", async () => {
    guestCart.add({ productId: "p1", variantId: "v1", quantity: 2 });
    vi.mocked(shop.previewCart)
      .mockResolvedValueOnce(cartOf([line({ _id: "v1", variantId: "v1" })]))
      .mockResolvedValueOnce(cartOf([line({ _id: "v1", variantId: "v1", quantity: 3, lineTotal: 525000 })]))
      .mockResolvedValueOnce(cartOf([]));
    render(<CartView />);
    await userEvent.click(await screen.findByRole("button", { name: "Tăng số lượng Toner bí đao" }));
    await waitFor(() => expect(guestCart.quantityOf("v1")).toBe(3));
    await waitFor(() => expect(useCartStore.getState().count).toBe(3));

    await userEvent.click(screen.getByRole("button", { name: "Xóa Toner bí đao khỏi giỏ" }));
    expect(await screen.findByText("Giỏ hàng của bạn đang trống")).toBeInTheDocument();
    expect(guestCart.items()).toEqual([]);
    expect(shop.updateCartItem).not.toHaveBeenCalled();
  });

  it("vừa đăng nhập: hiện thông báo gộp giỏ (món bị giảm số lượng / hết hàng)", async () => {
    useAuthStore.setState({ status: "authenticated", user: { _id: "u1" } });
    useCartStore.setState({ mergeNotes: ["Serum (50ml) đã hết hàng"] });
    vi.mocked(shop.getCart).mockResolvedValue(cartOf([line()]));
    render(<CartView />);
    expect(await screen.findByText("Serum (50ml) đã hết hàng")).toBeInTheDocument();
  });
});

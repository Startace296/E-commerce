import { vi } from "vitest";

// Mock cho "@/services/shop.service": mỗi hàm là vi.fn, từng test tự đặt giá trị trả về
export const shopMock = () => ({
  getCart: vi.fn(),
  addToCart: vi.fn(),
  updateCartItem: vi.fn(),
  removeCartItem: vi.fn(),
  placeOrder: vi.fn(),
  payOrder: vi.fn(),
  getPaymentMethods: vi.fn(async () => [{ key: "cod", label: "Thanh toán khi nhận hàng (COD)", enabled: true }]),
  confirmMomoReturn: vi.fn(),
  checkCoupon: vi.fn(),
  getAvailableCoupons: vi.fn(async () => []),
  listOrders: vi.fn(),
  getOrder: vi.fn(),
  cancelOrder: vi.fn(),
  updateProfile: vi.fn(),
  listAddresses: vi.fn(),
  addAddress: vi.fn(),
  updateAddress: vi.fn(),
  deleteAddress: vi.fn(),
  setDefaultAddress: vi.fn(),
});

export const ADDRESS = {
  fullName: "Nguyễn Thị Hoa",
  phone: "0912345678",
  province: "TP. Hồ Chí Minh",
  district: "Quận 3",
  ward: "Phường Võ Thị Sáu",
  street: "123 Nguyễn Đình Chiểu",
};

export const line = (overrides = {}) => ({
  _id: "line1",
  productId: "p1",
  variantId: "v1",
  name: "Toner bí đao",
  slug: "toner-bi-dao",
  image: "https://placehold.co/800x800/png?text=T",
  variantName: "140ml",
  sku: "TONER-140",
  price: 175000,
  compareAtPrice: null,
  stock: 10,
  quantity: 2,
  lineTotal: 350000,
  status: "ok",
  message: "",
  ...overrides,
});

export const cartOf = (items, overrides = {}) => {
  const subtotal = items.reduce((s, i) => s + i.lineTotal, 0);
  const shippingFee = subtotal === 0 || subtotal >= 500000 ? 0 : 30000;
  return {
    items,
    count: items.reduce((s, i) => s + i.quantity, 0),
    subtotal,
    shippingFee,
    total: subtotal + shippingFee,
    freeShippingMin: 500000,
    canCheckout: items.length > 0 && items.every((i) => i.status === "ok"),
    ...overrides,
  };
};

export const orderOf = (overrides = {}) => ({
  _id: "o1",
  orderNumber: "DH261127ABCDEF",
  status: "pending",
  paymentMethod: "cod",
  createdAt: "2026-11-27T10:00:00Z",
  shippingAddress: ADDRESS,
  note: "Giao giờ hành chính",
  items: [
    { name: "Toner bí đao", slug: "toner-bi-dao", variantName: "140ml", sku: "TONER-140", image: null, price: 175000, quantity: 2, lineTotal: 350000 },
  ],
  subtotal: 350000,
  shippingFee: 30000,
  total: 380000,
  statusHistory: [{ status: "pending", at: "2026-11-27T10:00:00Z", note: "Đặt hàng thành công" }],
  cancelReason: "",
  ...overrides,
});

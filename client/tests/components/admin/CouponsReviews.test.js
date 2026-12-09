import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as admin from "@/services/adminOrder.service";
import { resetNav } from "../../helpers/navigation-mock";
import { apiError } from "../../helpers/catalog-mock";
import { orderOf } from "../../helpers/shop-mock";
import AdminCoupons, { describeCoupon } from "@/components/admin/AdminCoupons";
import AdminReviews from "@/components/admin/AdminReviews";
import AdminOrderDetail from "@/components/admin/AdminOrderDetail";

vi.mock("next/navigation", async () => {
  const mod = await import("../../helpers/navigation-mock");
  return { ...mod.navigationMock(), useParams: () => ({ orderNumber: "DH261127ABCDEF" }) };
});
vi.mock("@/services/adminOrder.service", () => ({
  adminListCoupons: vi.fn(),
  adminCreateCoupon: vi.fn(),
  adminUpdateCoupon: vi.fn(),
  adminSetCouponActive: vi.fn(),
  adminDeleteCoupon: vi.fn(),
  adminListReviews: vi.fn(),
  adminSetReviewHidden: vi.fn(),
  adminReplyReview: vi.fn(),
  adminGetOrder: vi.fn(),
  adminUpdateOrderStatus: vi.fn(),
  adminRetryRefund: vi.fn(),
}));

beforeEach(() => {
  resetNav({ pathname: "/admin" });
  vi.spyOn(window, "confirm").mockReturnValue(true);
});

const coupon = (overrides = {}) => ({
  _id: "c1",
  code: "GIAM10",
  description: "Đơn đầu tiên",
  type: "percent",
  value: 10,
  maxDiscount: 50000,
  minSubtotal: 200000,
  startsAt: null,
  expiresAt: "2026-12-31T16:59:00Z",
  usageLimit: 100,
  perUserLimit: 1,
  usedCount: 3,
  isActive: true,
  state: "active",
  ...overrides,
});
const listOf = (items) => ({ items, page: 1, totalPages: 1, total: items.length, limit: 20 });

describe("Admin: mã giảm giá", () => {
  it("mô tả ưu đãi", () => {
    const text = (c) => describeCoupon(c).replace(/\s/g, " ");
    expect(text(coupon())).toBe("Giảm 10% (tối đa 50.000 ₫)");
    expect(text(coupon({ type: "fixed", value: 30000 }))).toBe("Giảm 30.000 ₫");
  });

  it("danh sách: ưu đãi, đơn tối thiểu, lượt dùng, trạng thái; mã đã dùng không có nút Xóa", async () => {
    vi.mocked(admin.adminListCoupons).mockResolvedValue(listOf([coupon(), coupon({ _id: "c2", code: "MOI", usedCount: 0, state: "inactive", isActive: false })]));
    render(<AdminCoupons />);
    const rows = await screen.findAllByTestId("coupon-row");
    expect(rows[0]).toHaveTextContent("GIAM10");
    expect(rows[0]).toHaveTextContent("Đơn từ 200.000");
    expect(rows[0]).toHaveTextContent("3 / 100");
    expect(rows[0]).toHaveTextContent("Đang áp dụng");
    expect(within(rows[0]).queryByRole("button", { name: "Xóa" })).not.toBeInTheDocument();
    expect(within(rows[1]).getByRole("button", { name: "Bật" })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("tab", { name: "Hết hạn" }));
    await waitFor(() => expect(admin.adminListCoupons).toHaveBeenLastCalledWith({ page: 1, limit: 20, state: "expired" }));
  });

  it("tạo mã: chuyển số, ô trống = không giới hạn, ngày giờ -> ISO; lỗi từ server hiện đúng ô", async () => {
    vi.mocked(admin.adminListCoupons).mockResolvedValue(listOf([]));
    vi.mocked(admin.adminCreateCoupon)
      .mockRejectedValueOnce(apiError(409, { message: "Mã này đã tồn tại", errors: { code: "Mã này đã tồn tại" } }))
      .mockResolvedValueOnce(coupon({ code: "TET2027" }));
    render(<AdminCoupons />);
    await userEvent.click(await screen.findByRole("button", { name: "+ Tạo mã giảm giá" }));
    const form = screen.getByRole("form", { name: "Tạo mã giảm giá" });
    await userEvent.type(within(form).getByLabelText("Mã"), "tet2027");
    await userEvent.type(within(form).getByLabelText("Mức giảm (%)"), "15");
    await userEvent.type(within(form).getByLabelText("Giảm tối đa (₫)"), "100000");
    await userEvent.type(within(form).getByLabelText("Hết hạn"), "2027-02-15T23:59");
    await userEvent.clear(within(form).getByLabelText("Số lượt mỗi khách"));
    await userEvent.click(within(form).getByLabelText(/Hiện ở trang thanh toán/));
    await userEvent.click(within(form).getByRole("button", { name: "Tạo mã" }));

    expect(admin.adminCreateCoupon).toHaveBeenCalledWith({
      code: "TET2027",
      description: "",
      type: "percent",
      value: 15,
      maxDiscount: 100000,
      minSubtotal: 0,
      startsAt: null,
      expiresAt: new Date("2027-02-15T23:59").toISOString(),
      usageLimit: null,
      perUserLimit: null,
      isActive: true,
      isPublic: true,
    });
    expect(await within(form).findAllByText("Mã này đã tồn tại")).toHaveLength(2); // thông báo chung + dưới ô Mã
    expect(within(form).getByLabelText("Mã")).toHaveAttribute("aria-invalid", "true");

    await userEvent.click(within(form).getByRole("button", { name: "Tạo mã" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Đã tạo mã TET2027");
    expect(screen.queryByRole("form", { name: "Tạo mã giảm giá" })).not.toBeInTheDocument();
  });

  it("đổi sang giảm số tiền: không còn ô giảm tối đa; sửa mã có sẵn; tắt; xóa mã chưa dùng", async () => {
    vi.mocked(admin.adminListCoupons).mockResolvedValue(listOf([coupon({ usedCount: 0 })]));
    vi.mocked(admin.adminUpdateCoupon).mockResolvedValue(coupon({ type: "fixed", value: 30000 }));
    render(<AdminCoupons />);
    const row = (await screen.findAllByTestId("coupon-row"))[0];
    await userEvent.click(within(row).getByRole("button", { name: "Sửa" }));
    const form = screen.getByRole("form", { name: "Sửa mã giảm giá" });
    expect(within(form).getByLabelText("Mã")).toHaveValue("GIAM10");
    await userEvent.selectOptions(within(form).getByLabelText("Loại"), "fixed");
    expect(within(form).queryByLabelText("Giảm tối đa (₫)")).not.toBeInTheDocument();
    await userEvent.clear(within(form).getByLabelText("Số tiền giảm (₫)"));
    await userEvent.type(within(form).getByLabelText("Số tiền giảm (₫)"), "30000");
    await userEvent.click(within(form).getByRole("button", { name: "Lưu" }));
    expect(admin.adminUpdateCoupon).toHaveBeenCalledWith("c1", expect.objectContaining({ type: "fixed", value: 30000, maxDiscount: null, minSubtotal: 200000 }));

    await userEvent.click(await within(screen.getAllByTestId("coupon-row")[0]).findByRole("button", { name: "Tắt" }));
    expect(admin.adminSetCouponActive).toHaveBeenCalledWith("c1", false);
    await userEvent.click(within(screen.getAllByTestId("coupon-row")[0]).getByRole("button", { name: "Xóa" }));
    expect(admin.adminDeleteCoupon).toHaveBeenCalledWith("c1");
  });
});

describe("Admin: đánh giá", () => {
  const item = (overrides = {}) => ({
    _id: "r1",
    rating: 1,
    comment: "Hàng giả",
    images: [],
    variantName: "30ml",
    isHidden: false,
    hiddenReason: "",
    createdAt: "2026-11-20T00:00:00Z",
    user: { name: "Hoa", email: "hoa@test.com" },
    product: { name: "Serum B5", slug: "serum-b5" },
    ...overrides,
  });

  it("danh sách kèm sản phẩm, người viết; ẩn kèm lý do (hỏi trước), bấm Hủy thì không gọi API; hiện lại", async () => {
    vi.mocked(admin.adminListReviews).mockResolvedValue({
      ...listOf([item(), item({ _id: "r2", isHidden: true, hiddenReason: "Spam" })]),
      counts: { all: 2, visible: 1, hidden: 1 },
    });
    const prompt = vi.spyOn(window, "prompt").mockReturnValueOnce(null).mockReturnValueOnce("  Ngôn từ không phù hợp ");
    render(<AdminReviews />);
    const cards = await screen.findAllByTestId("admin-review");
    expect(cards[0]).toHaveTextContent("Serum B5");
    expect(cards[0]).toHaveTextContent("Hoa · hoa@test.com");
    expect(cards[1]).toHaveTextContent("Lý do ẩn: Spam");
    expect(screen.getByRole("tab", { name: /Đã ẩn/ })).toHaveTextContent("1");

    await userEvent.click(within(cards[0]).getByRole("button", { name: "Ẩn đánh giá" }));
    expect(admin.adminSetReviewHidden).not.toHaveBeenCalled();
    await userEvent.click(within(cards[0]).getByRole("button", { name: "Ẩn đánh giá" }));
    expect(prompt).toHaveBeenCalledTimes(2);
    expect(admin.adminSetReviewHidden).toHaveBeenCalledWith("r1", { hidden: true, reason: "Ngôn từ không phù hợp" });
    expect(await screen.findByRole("status")).toHaveTextContent("Đã ẩn đánh giá");

    await userEvent.click(within(screen.getAllByTestId("admin-review")[1]).getByRole("button", { name: "Hiện lại" }));
    expect(admin.adminSetReviewHidden).toHaveBeenLastCalledWith("r2", { hidden: false, reason: "" });
  });

  it("lọc theo số sao, tìm theo sản phẩm / nội dung", async () => {
    vi.mocked(admin.adminListReviews).mockResolvedValue({ ...listOf([]), counts: { all: 0, visible: 0, hidden: 0 } });
    render(<AdminReviews />);
    await screen.findByText("Không có đánh giá nào");
    await userEvent.selectOptions(screen.getByLabelText("Số sao"), "1");
    await userEvent.type(screen.getByLabelText("Tìm đánh giá"), "serum");
    await userEvent.click(screen.getByRole("button", { name: "Tìm" }));
    await waitFor(() => expect(admin.adminListReviews).toHaveBeenLastCalledWith({ page: 1, limit: 20, rating: "1", q: "serum" }));
  });
});

describe("Admin: đơn MoMo", () => {
  it("chưa thanh toán: chỉ có nút Hủy, kèm giải thích", async () => {
    vi.mocked(admin.adminGetOrder).mockResolvedValue(
      orderOf({ paymentMethod: "momo", payment: { status: "unpaid", expiresAt: "2026-12-01T10:30:00Z" } })
    );
    render(<AdminOrderDetail />);
    const actions = await screen.findByRole("region", { name: "Xử lý đơn hàng" });
    expect(within(actions).getAllByRole("button").map((b) => b.textContent)).toEqual(["Hủy đơn"]);
    expect(screen.getByRole("note")).toHaveTextContent("chờ khách thanh toán MoMo");
    expect(screen.getByTestId("admin-payment-status")).toHaveTextContent("Chưa thanh toán");
  });

  it("đã thanh toán: xác nhận bình thường, hiện mã giao dịch; hủy thì báo sẽ hoàn tiền", async () => {
    vi.mocked(admin.adminGetOrder).mockResolvedValue(
      orderOf({ paymentMethod: "momo", payment: { status: "paid", transId: "4088878653", paidAt: "2026-12-01T10:00:00Z" } })
    );
    render(<AdminOrderDetail />);
    const actions = await screen.findByRole("region", { name: "Xử lý đơn hàng" });
    expect(within(actions).getByRole("button", { name: "Xác nhận đơn" })).toBeInTheDocument();
    expect(screen.getByText(/4088878653/)).toBeInTheDocument();
    await userEvent.click(within(actions).getByRole("button", { name: "Hủy đơn" }));
    expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining("tiền sẽ được hoàn tự động"));
  });

  it("hoàn tiền thất bại: hiện lỗi, nút thử lại", async () => {
    vi.mocked(admin.adminGetOrder).mockResolvedValue(
      orderOf({ status: "cancelled", paymentMethod: "momo", payment: { status: "refund_failed", transId: "777", lastError: "Hoàn tiền thất bại: lỗi hệ thống" } })
    );
    vi.mocked(admin.adminRetryRefund).mockResolvedValue(orderOf({ status: "cancelled", paymentMethod: "momo", payment: { status: "refunded" } }));
    render(<AdminOrderDetail />);
    const box = await screen.findByRole("region", { name: "Hoàn tiền" });
    expect(box).toHaveTextContent("lỗi hệ thống");
    await userEvent.click(within(box).getByRole("button", { name: "Thử hoàn tiền lại" }));
    expect(admin.adminRetryRefund).toHaveBeenCalledWith("DH261127ABCDEF");
    expect(await screen.findByRole("status")).toHaveTextContent("Đã hoàn tiền qua MoMo");
    expect(screen.queryByRole("region", { name: "Hoàn tiền" })).not.toBeInTheDocument();
  });
});

describe("Admin: trả lời đánh giá", () => {
  const item = (overrides = {}) => ({
    _id: "r1",
    rating: 3,
    comment: "Hơi khô",
    images: [],
    isHidden: false,
    createdAt: "2026-11-20T00:00:00Z",
    user: { name: "Hoa", email: "hoa@test.com" },
    product: { name: "Serum B5", slug: "serum-b5" },
    reply: null,
    ...overrides,
  });

  it("viết trả lời (bỏ khoảng trắng), sửa, xóa (hỏi trước); lỗi server hiện ra", async () => {
    vi.mocked(admin.adminListReviews).mockResolvedValue({ ...listOf([item()]), counts: { all: 1, visible: 1, hidden: 0 } });
    vi.mocked(admin.adminReplyReview)
      .mockResolvedValueOnce({ _id: "r1", reply: { text: "Cảm ơn chị!", at: "2026-12-01T03:00:00Z" } })
      .mockRejectedValueOnce(apiError(400, { message: "Câu trả lời tối đa 1000 ký tự" }))
      .mockResolvedValueOnce({ _id: "r1", reply: null });
    render(<AdminReviews />);
    const card = (await screen.findAllByTestId("admin-review"))[0];
    await userEvent.click(within(card).getByRole("button", { name: "Trả lời" }));
    const box = within(card).getByLabelText(/Trả lời của cửa hàng/);
    expect(within(card).getByRole("button", { name: "Gửi trả lời" })).toBeDisabled();
    await userEvent.type(box, "  Cảm ơn chị!  ");
    await userEvent.click(within(card).getByRole("button", { name: "Gửi trả lời" }));
    expect(admin.adminReplyReview).toHaveBeenCalledWith("r1", "Cảm ơn chị!");
    expect(await within(card).findByTestId("admin-reply")).toHaveTextContent("Cảm ơn chị!");
    expect(screen.getByRole("status")).toHaveTextContent("Đã lưu câu trả lời");

    await userEvent.click(within(card).getByRole("button", { name: "Sửa trả lời" }));
    expect(within(card).getByLabelText(/Trả lời của cửa hàng/)).toHaveValue("Cảm ơn chị!");
    await userEvent.click(within(card).getByRole("button", { name: "Gửi trả lời" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("tối đa 1000");
    await userEvent.click(within(card).getByRole("button", { name: "Hủy" }));

    await userEvent.click(within(card).getByRole("button", { name: "Xóa trả lời" }));
    expect(window.confirm).toHaveBeenCalledWith("Xóa câu trả lời này?");
    expect(admin.adminReplyReview).toHaveBeenLastCalledWith("r1", "");
    await waitFor(() => expect(within(card).queryByTestId("admin-reply")).not.toBeInTheDocument());
    expect(within(card).getByRole("button", { name: "Trả lời" })).toBeInTheDocument();
  });
});

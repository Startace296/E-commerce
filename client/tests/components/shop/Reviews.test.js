import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as reviews from "@/services/review.service";
import { resetNav } from "../../helpers/navigation-mock";
import { apiError } from "../../helpers/catalog-mock";
import { useAuthStore } from "@/store/authStore";
import ProductReviews from "@/components/shop/ProductReviews";
import ProductCard from "@/components/shop/ProductCard";
import Stars, { formatRating } from "@/components/ui/Stars";

vi.mock("next/navigation", async () => (await import("../../helpers/navigation-mock")).navigationMock());
vi.mock("@/services/review.service", () => ({
  listReviews: vi.fn(),
  getMyReview: vi.fn(),
  createReview: vi.fn(),
  updateReview: vi.fn(),
  deleteReview: vi.fn(),
  uploadReviewImage: vi.fn(),
}));

const review = (overrides = {}) => ({
  _id: "r1",
  rating: 5,
  comment: "Thấm nhanh",
  images: [],
  variantName: "30ml",
  author: "Hòa N.",
  createdAt: "2026-11-20T00:00:00Z",
  edited: false,
  ...overrides,
});
const pageOf = (items, overrides = {}) => ({
  items,
  page: 1,
  totalPages: 1,
  total: items.length,
  summary: { average: 4.3, count: 7, distribution: { 5: 4, 4: 1, 3: 1, 2: 0, 1: 1 }, withImages: 2 },
  ...overrides,
});
const IMG = { url: "https://res.cloudinary.com/demo/image/upload/v1/cosmetics-shop/reviews/a.jpg", publicId: "cosmetics-shop/reviews/a" };

beforeEach(() => {
  resetNav({ pathname: "/products/serum-b5" });
  vi.spyOn(window, "confirm").mockReturnValue(true);
});

describe("Hiển thị sao", () => {
  it("nhãn đọc được cho trình đọc màn hình, phủ màu theo tỉ lệ", () => {
    render(<Stars value={4.25} />);
    const stars = screen.getByRole("img", { name: "4,3 trên 5 sao" });
    expect(stars.lastChild.style.width).toBe("85%");
    expect(formatRating(4)).toBe("4,0");
  });

  it("thẻ sản phẩm hiện sao + số đánh giá khi đã có đánh giá", () => {
    const base = { _id: "p", slug: "s", name: "Serum", minPrice: 1, maxPrice: 1, totalStock: 1, images: [] };
    const { rerender } = render(<ProductCard product={{ ...base, ratingAvg: 4.5, ratingCount: 12 }} />);
    expect(screen.getByRole("img", { name: "4,5 trên 5 sao" })).toBeInTheDocument();
    expect(screen.getByText("(12)")).toBeInTheDocument();
    rerender(<ProductCard product={{ ...base, ratingAvg: 0, ratingCount: 0 }} />);
    expect(screen.queryByTestId("stars")).not.toBeInTheDocument();
  });
});

describe("Đánh giá trên trang sản phẩm", () => {
  it("tổng hợp điểm + phân bố sao; lọc theo sao / có ảnh gọi lại API; xem thêm nối tiếp", async () => {
    useAuthStore.setState({ status: "unauthenticated", user: null });
    vi.mocked(reviews.listReviews)
      .mockResolvedValueOnce(pageOf([review(), review({ _id: "r2", rating: 1, images: [IMG] })], { totalPages: 2, total: 7 }))
      .mockResolvedValueOnce(pageOf([review({ _id: "r3", author: "Lan" })], { page: 2, totalPages: 2, total: 7 }))
      .mockResolvedValue(pageOf([review({ _id: "r4", rating: 1 })]));
    render(<ProductReviews slug="serum-b5" />);

    expect(await screen.findByTestId("rating-average")).toHaveTextContent("4,3");
    expect(screen.getByText("7 đánh giá")).toBeInTheDocument();
    expect(screen.getByTestId("dist-5")).toHaveTextContent("4");
    expect(screen.getAllByTestId("review")).toHaveLength(2);
    expect(screen.getAllByTestId("review")[1].querySelector("img")).toHaveAttribute("src", IMG.url);
    expect(reviews.listReviews).toHaveBeenCalledWith("serum-b5", { page: 1, limit: 5 });

    await userEvent.click(screen.getByRole("button", { name: "Xem thêm đánh giá (5)" }));
    await waitFor(() => expect(screen.getAllByTestId("review")).toHaveLength(3));
    expect(reviews.listReviews).toHaveBeenLastCalledWith("serum-b5", { page: 2, limit: 5 });

    await userEvent.click(screen.getByRole("button", { name: "1 sao (1)" }));
    await waitFor(() => expect(reviews.listReviews).toHaveBeenLastCalledWith("serum-b5", { page: 1, limit: 5, rating: 1 }));
    await userEvent.click(screen.getByRole("button", { name: "Có ảnh (2)" }));
    await waitFor(() => expect(reviews.listReviews).toHaveBeenLastCalledWith("serum-b5", { page: 1, limit: 5, withImages: 1 }));
  });

  it("chưa đăng nhập: mời đăng nhập (quay lại đúng mục đánh giá)", async () => {
    useAuthStore.setState({ status: "unauthenticated", user: null });
    vi.mocked(reviews.listReviews).mockResolvedValue(pageOf([], { summary: { average: 0, count: 0, distribution: {}, withImages: 0 } }));
    render(<ProductReviews slug="serum-b5" />);
    expect(await screen.findByText("Chưa có đánh giá nào. Hãy là người đầu tiên!")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Đăng nhập" })).toHaveAttribute("href", "/login?redirect=%2Fproducts%2Fserum-b5%23reviews");
    expect(reviews.getMyReview).not.toHaveBeenCalled();
  });

  it("đã đăng nhập nhưng chưa mua: báo lý do, không có form", async () => {
    useAuthStore.setState({ status: "authenticated", user: { _id: "u1" } });
    vi.mocked(reviews.listReviews).mockResolvedValue(pageOf([review()]));
    vi.mocked(reviews.getMyReview).mockResolvedValue({ canReview: false, review: null, reason: "Chỉ khách đã mua và nhận hàng mới đánh giá được sản phẩm này." });
    render(<ProductReviews slug="serum-b5" />);
    expect(await screen.findByText(/Chỉ khách đã mua và nhận hàng/)).toBeInTheDocument();
    expect(screen.queryByRole("form", { name: "Viết đánh giá" })).not.toBeInTheDocument();
  });

  it("đã nhận hàng: viết đánh giá (bắt chọn sao), tải ảnh, gửi; danh sách tải lại", async () => {
    useAuthStore.setState({ status: "authenticated", user: { _id: "u1" } });
    vi.mocked(reviews.listReviews).mockResolvedValue(pageOf([review()]));
    vi.mocked(reviews.getMyReview).mockResolvedValue({ canReview: true, review: null, reason: "" });
    vi.mocked(reviews.uploadReviewImage).mockResolvedValue(IMG);
    vi.mocked(reviews.createReview).mockResolvedValue(review({ _id: "mine", rating: 4, comment: "Tốt", images: [IMG] }));
    render(<ProductReviews slug="serum-b5" />);

    const form = await screen.findByRole("form", { name: "Viết đánh giá" });
    await userEvent.click(within(form).getByRole("button", { name: "Gửi đánh giá" }));
    expect(within(form).getByText("Vui lòng chọn số sao")).toBeInTheDocument();
    expect(reviews.createReview).not.toHaveBeenCalled();

    await userEvent.click(within(form).getByRole("radio", { name: "4 sao: Tốt" }));
    await userEvent.type(within(form).getByLabelText("Nhận xét (không bắt buộc)"), "  Tốt  ");
    const file = new File(["x"], "a.jpg", { type: "image/jpeg" });
    await userEvent.upload(within(form).getByLabelText("Chọn ảnh"), file);
    await waitFor(() => expect(reviews.uploadReviewImage).toHaveBeenCalledWith(file));
    await userEvent.click(within(form).getByRole("button", { name: "Gửi đánh giá" }));

    expect(reviews.createReview).toHaveBeenCalledWith("serum-b5", { rating: 4, comment: "Tốt", images: [IMG] });
    expect(await screen.findByRole("status")).toHaveTextContent("Cảm ơn bạn đã đánh giá!");
    expect(within(screen.getByTestId("my-review")).getByText("Đánh giá của bạn")).toBeInTheDocument();
    await waitFor(() => expect(reviews.listReviews).toHaveBeenCalledTimes(2));
  });

  it("đánh giá của mình: thấy đang bị ẩn + lý do; sửa; xóa thì viết lại được", async () => {
    useAuthStore.setState({ status: "authenticated", user: { _id: "u1" } });
    vi.mocked(reviews.listReviews).mockResolvedValue(pageOf([]));
    const mine = review({ _id: "mine", rating: 2, comment: "Hơi rít", isHidden: true, hiddenReason: "Spam" });
    vi.mocked(reviews.getMyReview).mockResolvedValue({ canReview: false, review: mine, reason: "" });
    vi.mocked(reviews.updateReview).mockResolvedValue({ ...mine, rating: 3 });
    render(<ProductReviews slug="serum-b5" />);

    const box = await screen.findByTestId("my-review");
    expect(box).toHaveTextContent("Đánh giá đang bị ẩn: Spam.");
    await userEvent.click(within(box).getByRole("button", { name: "Sửa" }));
    await userEvent.click(screen.getByRole("radio", { name: "3 sao: Bình thường" }));
    await userEvent.click(screen.getByRole("button", { name: "Lưu đánh giá" }));
    expect(reviews.updateReview).toHaveBeenCalledWith("mine", { rating: 3, comment: "Hơi rít", images: [] });
    expect(await screen.findByRole("status")).toHaveTextContent("Đã cập nhật đánh giá.");

    await userEvent.click(within(screen.getByTestId("my-review")).getByRole("button", { name: "Xóa" }));
    expect(reviews.deleteReview).toHaveBeenCalledWith("mine");
    expect(await screen.findByRole("form", { name: "Viết đánh giá" })).toBeInTheDocument();
  });

  it("server từ chối (vd. đã đánh giá) -> hiện lỗi trong form", async () => {
    useAuthStore.setState({ status: "authenticated", user: { _id: "u1" } });
    vi.mocked(reviews.listReviews).mockResolvedValue(pageOf([]));
    vi.mocked(reviews.getMyReview).mockResolvedValue({ canReview: true, review: null, reason: "" });
    vi.mocked(reviews.createReview).mockRejectedValue(apiError(409, { message: "Bạn đã đánh giá sản phẩm này. Hãy sửa đánh giá cũ." }));
    render(<ProductReviews slug="serum-b5" />);
    const form = await screen.findByRole("form", { name: "Viết đánh giá" });
    await userEvent.click(within(form).getByRole("radio", { name: "5 sao: Rất tốt" }));
    await userEvent.click(within(form).getByRole("button", { name: "Gửi đánh giá" }));
    expect(await within(form).findByRole("alert")).toHaveTextContent("Bạn đã đánh giá sản phẩm này");
  });
});

describe("Phản hồi của cửa hàng", () => {
  it("hiện ngay dưới đánh giá", async () => {
    useAuthStore.setState({ status: "unauthenticated", user: null });
    vi.mocked(reviews.listReviews).mockResolvedValue(
      pageOf([review({ reply: { text: "Cảm ơn bạn đã tin dùng!", at: "2026-11-21T00:00:00Z" } }), review({ _id: "r2" })])
    );
    render(<ProductReviews slug="serum-b5" />);
    const items = await screen.findAllByTestId("review");
    expect(within(items[0]).getByTestId("review-reply")).toHaveTextContent("Phản hồi từ Cosmetics Shop");
    expect(within(items[0]).getByTestId("review-reply")).toHaveTextContent("Cảm ơn bạn đã tin dùng!");
    expect(within(items[1]).queryByTestId("review-reply")).not.toBeInTheDocument();
  });
});

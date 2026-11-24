import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as catalog from "@/services/catalog.service";
import OrphanImagesCard, { MAX_THUMBS, thumbUrl } from "@/components/admin/OrphanImagesCard";
import { apiError } from "../../helpers/catalog-mock";

vi.mock("@/services/catalog.service", async () => (await import("../../helpers/catalog-mock")).catalogMock());

const img = (n) => ({
  publicId: `cosmetics-shop/img${n}`,
  url: `https://res.cloudinary.com/demo/image/upload/v1/cosmetics-shop/img${n}.jpg`,
  bytes: 1024,
  createdAt: "2026-11-20T00:00:00.000Z",
});
const preview = (overrides = {}) => ({
  scanned: 10,
  tooNew: 0,
  minAgeHours: 24,
  totalBytes: 2048,
  safetyTripped: false,
  orphans: [img(1), img(2)],
  ...overrides,
});

const checkButton = () => screen.getByRole("button", { name: /Kiểm tra/ });

beforeEach(() => {
  vi.spyOn(window, "confirm").mockReturnValue(true);
});

describe("OrphanImagesCard", () => {
  it("không tự gọi API khi mở trang (Admin API của Cloudinary có giới hạn số lần gọi)", () => {
    render(<OrphanImagesCard />);
    expect(catalog.previewOrphanImages).not.toHaveBeenCalled();
    expect(checkButton()).toHaveTextContent("Kiểm tra ảnh mồ côi");
  });

  it("kiểm tra -> xem trước -> xác nhận -> xóa đúng các ảnh đã xem", async () => {
    vi.mocked(catalog.previewOrphanImages).mockResolvedValue(preview());
    vi.mocked(catalog.cleanupOrphanImages).mockResolvedValue({
      deleted: ["cosmetics-shop/img1", "cosmetics-shop/img2"],
      failed: [],
      skipped: [],
    });
    render(<OrphanImagesCard />);

    await userEvent.click(checkButton());
    expect(await screen.findByText(/ảnh mồ côi \(2 KB\) trong tổng số/)).toBeInTheDocument();
    expect(screen.getAllByRole("img")).toHaveLength(2);
    expect(screen.getByAltText("cosmetics-shop/img1")).toHaveAttribute(
      "src",
      "https://res.cloudinary.com/demo/image/upload/c_fill,w_160,h_160,f_auto,q_auto/v1/cosmetics-shop/img1.jpg"
    );

    await userEvent.click(screen.getByRole("button", { name: "Xóa 2 ảnh" }));

    expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining("Xóa vĩnh viễn 2 ảnh"));
    expect(catalog.cleanupOrphanImages).toHaveBeenCalledWith(["cosmetics-shop/img1", "cosmetics-shop/img2"], {
      force: false,
    });
    expect(await screen.findByRole("status")).toHaveTextContent("Đã xóa 2 ảnh.");
    expect(screen.queryByTestId("orphan-preview")).not.toBeInTheDocument();
  });

  it("bấm Hủy ở hộp xác nhận -> không xóa", async () => {
    vi.mocked(window.confirm).mockReturnValue(false);
    vi.mocked(catalog.previewOrphanImages).mockResolvedValue(preview());
    render(<OrphanImagesCard />);
    await userEvent.click(checkButton());
    await userEvent.click(await screen.findByRole("button", { name: "Xóa 2 ảnh" }));
    expect(catalog.cleanupOrphanImages).not.toHaveBeenCalled();
    expect(screen.getByTestId("orphan-preview")).toBeInTheDocument();
  });

  it("báo ảnh bị giữ lại (vừa được dùng) và ảnh xóa lỗi", async () => {
    vi.mocked(catalog.previewOrphanImages).mockResolvedValue(preview({ orphans: [img(1), img(2), img(3)] }));
    vi.mocked(catalog.cleanupOrphanImages).mockResolvedValue({
      deleted: ["cosmetics-shop/img1"],
      failed: ["cosmetics-shop/img3"],
      skipped: ["cosmetics-shop/img2"],
    });
    render(<OrphanImagesCard />);
    await userEvent.click(checkButton());
    await userEvent.click(await screen.findByRole("button", { name: "Xóa 3 ảnh" }));
    const status = await screen.findByRole("status");
    expect(status).toHaveTextContent("Đã xóa 1 ảnh.");
    expect(status).toHaveTextContent("1 ảnh được giữ lại");
    expect(status).toHaveTextContent("1 ảnh xóa lỗi");
  });

  it("không có ảnh mồ côi: báo rõ, không có nút xóa; nói về ảnh còn mới", async () => {
    vi.mocked(catalog.previewOrphanImages).mockResolvedValue(preview({ orphans: [], totalBytes: 0, tooNew: 3 }));
    render(<OrphanImagesCard />);
    await userEvent.click(checkButton());
    expect(await screen.findByText(/Không có ảnh mồ côi nào cần xóa \(10 ảnh đã kiểm tra\)/)).toBeInTheDocument();
    expect(screen.getByText(/3 ảnh chưa dùng nhưng mới upload chưa quá 24 giờ/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Xóa/ })).not.toBeInTheDocument();
  });

  it("chạm ngưỡng an toàn: cảnh báo, nút 'Vẫn xóa', gửi force: true", async () => {
    vi.mocked(catalog.previewOrphanImages).mockResolvedValue(preview({ safetyTripped: true }));
    vi.mocked(catalog.cleanupOrphanImages).mockResolvedValue({ deleted: [], failed: [], skipped: [] });
    render(<OrphanImagesCard />);
    await userEvent.click(checkButton());
    expect(await screen.findByRole("alert")).toHaveTextContent("quá nửa thư mục");
    await userEvent.click(screen.getByRole("button", { name: "Vẫn xóa 2 ảnh" }));
    expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining("CẢNH BÁO"));
    expect(catalog.cleanupOrphanImages).toHaveBeenCalledWith(expect.any(Array), { force: true });
  });

  it("chỉ hiện tối đa MAX_THUMBS ảnh nhỏ, phần còn lại ghi số lượng", async () => {
    const many = Array.from({ length: MAX_THUMBS + 5 }, (_, i) => img(i));
    vi.mocked(catalog.previewOrphanImages).mockResolvedValue(preview({ orphans: many, scanned: 100 }));
    render(<OrphanImagesCard />);
    await userEvent.click(checkButton());
    expect(await screen.findByText("và 5 ảnh khác")).toBeInTheDocument();
    expect(screen.getAllByRole("img")).toHaveLength(MAX_THUMBS);
  });

  it("lỗi API (vd. chưa cấu hình Cloudinary) hiện thông báo của server", async () => {
    vi.mocked(catalog.previewOrphanImages).mockRejectedValue(
      apiError(503, { message: "Chưa cấu hình Cloudinary trên server" })
    );
    render(<OrphanImagesCard />);
    await userEvent.click(checkButton());
    expect(await screen.findByRole("alert")).toHaveTextContent("Chưa cấu hình Cloudinary trên server");
  });

  it("lỗi khi xóa: giữ nguyên bản xem trước để thử lại", async () => {
    vi.mocked(catalog.previewOrphanImages).mockResolvedValue(preview());
    vi.mocked(catalog.cleanupOrphanImages).mockRejectedValue(apiError(409, { message: "Dừng: định xóa 2/2 ảnh" }));
    render(<OrphanImagesCard />);
    await userEvent.click(checkButton());
    await userEvent.click(await screen.findByRole("button", { name: "Xóa 2 ảnh" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Dừng: định xóa 2/2 ảnh");
    expect(screen.getByTestId("orphan-preview")).toBeInTheDocument();
  });

  it("khóa nút trong lúc đang kiểm tra", async () => {
    let resolve;
    vi.mocked(catalog.previewOrphanImages).mockReturnValue(new Promise((r) => (resolve = r)));
    render(<OrphanImagesCard />);
    await userEvent.click(checkButton());
    expect(screen.getByRole("button", { name: "Đang kiểm tra…" })).toBeDisabled();
    resolve(preview());
    await waitFor(() => expect(screen.getByRole("button", { name: "Kiểm tra lại" })).toBeEnabled());
  });

  it("thumbUrl chỉ chèn biến đổi cho URL Cloudinary", () => {
    expect(thumbUrl("https://placehold.co/600x600")).toBe("https://placehold.co/600x600");
    expect(thumbUrl(undefined)).toBeUndefined();
  });
});

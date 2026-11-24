import { beforeEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as catalog from "@/services/catalog.service";
import ImageUploader from "@/components/admin/ImageUploader";
import { apiError, imageFile, stubObjectUrl } from "../../helpers/catalog-mock";

vi.mock("@/services/catalog.service", async () => (await import("../../helpers/catalog-mock")).catalogMock());

const img = (n) => ({ url: `https://res.cloudinary.com/x/cosmetics-shop/${n}.jpg`, publicId: `cosmetics-shop/${n}` });

// Bọc ImageUploader trong state thật như form cha; hiện value ra để kiểm tra
function Harness({ initial = [], max, onBusy = () => {} }) {
  const [images, setImages] = useState(initial);
  return (
    <>
      <ImageUploader value={images} onChange={setImages} max={max} onBusyChange={onBusy} />
      <output data-testid="value">{JSON.stringify(images)}</output>
    </>
  );
}
const value = () => JSON.parse(screen.getByTestId("value").textContent);

beforeEach(() => {
  stubObjectUrl();
  vi.mocked(catalog.deleteUploadedImage).mockResolvedValue();
});

describe("ImageUploader", () => {
  it("chọn 3 ảnh -> upload song song, xong thì cả 3 vào value (không mất ảnh nào)", async () => {
    // Test tự quyết định lúc nào từng upload xong
    const resolvers = [];
    vi.mocked(catalog.uploadImage).mockImplementation(
      (file, onProgress) =>
        new Promise((resolve) => {
          onProgress(50);
          resolvers.push(resolve);
        })
    );
    const onBusy = vi.fn();
    render(<Harness onBusy={onBusy} />);

    await userEvent.upload(screen.getByTestId("image-input"), [imageFile("1.png"), imageFile("2.png"), imageFile("3.png")]);
    expect(await screen.findAllByText(/Đang tải 50%/)).toHaveLength(3);
    expect(onBusy).toHaveBeenLastCalledWith(true);

    // Xong theo thứ tự ngược: các cập nhật đồng thời không được ghi đè nhau
    await act(async () => {
      resolvers[2](img(3));
      resolvers[1](img(2));
      resolvers[0](img(1));
    });
    await waitFor(() => expect(value()).toHaveLength(3));
    expect(catalog.uploadImage).toHaveBeenCalledTimes(3);
    expect(value().map((i) => i.publicId).sort()).toEqual(["cosmetics-shop/1", "cosmetics-shop/2", "cosmetics-shop/3"]);
    expect(onBusy).toHaveBeenLastCalledWith(false);
    expect(screen.getByText("Ảnh chính")).toBeInTheDocument();
  });

  it("file sai loại / quá lớn bị chặn trước khi upload", async () => {
    render(<Harness />);
    await userEvent.upload(screen.getByTestId("image-input"), [imageFile("a.png", "image/png", 6 * 1024 * 1024)], {
      applyAccept: false,
    });
    expect(screen.getByRole("alert")).toHaveTextContent(/5MB/);
    expect(catalog.uploadImage).not.toHaveBeenCalled();
  });

  it("vượt số ảnh tối đa -> chỉ nhận phần còn chỗ", async () => {
    vi.mocked(catalog.uploadImage).mockResolvedValue(img(9));
    render(<Harness initial={[img(1)]} max={2} />);
    await userEvent.upload(screen.getByTestId("image-input"), [imageFile("a.png"), imageFile("b.png")]);
    expect(screen.getByRole("alert")).toHaveTextContent(/Chỉ thêm được 1 ảnh/);
    await waitFor(() => expect(value()).toHaveLength(2));
    expect(catalog.uploadImage).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Thêm ảnh")).not.toBeInTheDocument();
  });

  it("upload lỗi -> hiện lỗi trên ô ảnh, bấm Bỏ qua để gỡ", async () => {
    vi.mocked(catalog.uploadImage).mockRejectedValue(apiError(503, { message: "Chưa cấu hình Cloudinary" }));
    render(<Harness />);
    await userEvent.upload(screen.getByTestId("image-input"), [imageFile()]);
    expect(await screen.findByText("Chưa cấu hình Cloudinary")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Bỏ qua" }));
    expect(screen.queryByText("Chưa cấu hình Cloudinary")).not.toBeInTheDocument();
    expect(value()).toEqual([]);
  });

  it("đổi thứ tự ảnh bằng nút ← →", async () => {
    render(<Harness initial={[img(1), img(2), img(3)]} />);
    await userEvent.click(screen.getByRole("button", { name: "Đưa ảnh 3 lên trước" }));
    expect(value().map((i) => i.publicId)).toEqual(["cosmetics-shop/1", "cosmetics-shop/3", "cosmetics-shop/2"]);
    expect(screen.getByRole("button", { name: "Đưa ảnh 1 lên trước" })).toBeDisabled();
  });

  it("xóa ảnh vừa upload -> gọi dọn Cloudinary; xóa ảnh đã lưu từ trước -> không gọi", async () => {
    vi.mocked(catalog.uploadImage).mockResolvedValue(img(5));
    render(<Harness initial={[img(1)]} />);
    await userEvent.upload(screen.getByTestId("image-input"), [imageFile()]);
    await waitFor(() => expect(value()).toHaveLength(2));

    await userEvent.click(screen.getByRole("button", { name: "Xóa ảnh 2" }));
    expect(catalog.deleteUploadedImage).toHaveBeenCalledWith("cosmetics-shop/5");

    await userEvent.click(screen.getByRole("button", { name: "Xóa ảnh 1" }));
    expect(catalog.deleteUploadedImage).toHaveBeenCalledTimes(1);
    expect(value()).toEqual([]);
  });

  it("max = 1 (logo): không có nút đổi thứ tự, không có nhãn Ảnh chính", () => {
    render(<Harness initial={[img(1)]} max={1} />);
    const list = screen.getByRole("list", { name: "Danh sách ảnh" });
    expect(within(list).queryByRole("button", { name: /Đưa ảnh/ })).not.toBeInTheDocument();
    expect(screen.queryByText("Ảnh chính")).not.toBeInTheDocument();
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as catalog from "@/services/catalog.service";
import ProductForm from "@/components/admin/ProductForm";
import { nav } from "../../helpers/navigation-mock";
import { apiError, imageFile, stubObjectUrl } from "../../helpers/catalog-mock";

vi.mock("next/navigation", async () => (await import("../../helpers/navigation-mock")).navigationMock());
vi.mock("@/services/catalog.service", async () => (await import("../../helpers/catalog-mock")).catalogMock());

const categories = [{ _id: "c1", name: "Serum" }, { _id: "c2", name: "Toner" }];
const brands = [{ _id: "b1", name: "Klairs" }];
const img = (n) => ({ url: `https://res.cloudinary.com/x/cosmetics-shop/${n}.jpg`, publicId: `cosmetics-shop/${n}` });

beforeEach(() => {
  stubObjectUrl();
  vi.mocked(catalog.adminListCategories).mockResolvedValue(categories);
  vi.mocked(catalog.adminListBrands).mockResolvedValue(brands);
});

const field = (label, i) => screen.getByLabelText(`${label} - biến thể ${i}`);

async function fillBasics() {
  await userEvent.type(screen.getByLabelText("Tên sản phẩm *"), "Serum Vitamin C");
  await waitFor(() => expect(screen.getByLabelText("Danh mục *")).toBeEnabled());
  await userEvent.selectOptions(screen.getByLabelText("Danh mục *"), "c1");
  await userEvent.selectOptions(screen.getByLabelText("Thương hiệu *"), "b1");
}

describe("ProductForm - thêm mới", () => {
  it("tiêu chí hoàn thành: 2 dung tích + 3 ảnh -> gửi đúng dữ liệu lên API", async () => {
    let n = 0;
    vi.mocked(catalog.uploadImage).mockImplementation(async () => img(++n));
    vi.mocked(catalog.createProduct).mockResolvedValue({ _id: "p1" });
    render(<ProductForm />);

    await fillBasics();
    await userEvent.upload(screen.getByTestId("image-input"), [imageFile("1.png"), imageFile("2.png"), imageFile("3.png")]);
    await waitFor(() => expect(screen.getAllByRole("button", { name: /Xóa ảnh/ })).toHaveLength(3));

    await userEvent.type(field("Dung tích / tên", 1), "35ml");
    await userEvent.type(field("Giá bán (₫)", 1), "365000");
    await userEvent.type(field("Giá gốc (₫)", 1), "420000");
    await userEvent.type(field("Tồn kho", 1), "20");
    await userEvent.click(screen.getByRole("button", { name: "+ Thêm biến thể" }));
    await userEvent.type(field("Dung tích / tên", 2), "70ml");
    await userEvent.type(field("Giá bán (₫)", 2), "620000");
    await userEvent.type(field("Tồn kho", 2), "8");

    await userEvent.click(screen.getByRole("button", { name: "Thêm sản phẩm" }));

    await waitFor(() => expect(catalog.createProduct).toHaveBeenCalledTimes(1));
    const body = vi.mocked(catalog.createProduct).mock.calls[0][0];
    expect(body).toMatchObject({ name: "Serum Vitamin C", category: "c1", brand: "b1", isActive: true, slug: "" });
    expect(body.images).toEqual([img(1), img(2), img(3)]);
    expect(body.variants).toEqual([
      { name: "35ml", sku: "", price: "365000", compareAtPrice: "420000", stock: "20" },
      { name: "70ml", sku: "", price: "620000", compareAtPrice: null, stock: "8" },
    ]);
    expect(nav.router.push).toHaveBeenCalledWith("/admin/products");
  });

  it("lỗi phía client -> không gọi API, hiện lỗi đúng ô", async () => {
    render(<ProductForm />);
    await userEvent.click(screen.getByRole("button", { name: "Thêm sản phẩm" }));
    expect(screen.getByText("Vui lòng nhập tên sản phẩm")).toBeInTheDocument();
    expect(screen.getByText("Nhập giá")).toBeInTheDocument();
    expect(field("Giá bán (₫)", 1)).toHaveAttribute("aria-invalid", "true");
    expect(catalog.createProduct).not.toHaveBeenCalled();
  });

  it("lỗi từ server (SKU trùng) hiện dưới đúng biến thể", async () => {
    vi.mocked(catalog.createProduct).mockRejectedValue(
      apiError(409, { message: "SKU bị trùng", errors: { "variants.0.sku": "SKU đã được sản phẩm khác dùng" } })
    );
    render(<ProductForm />);
    await fillBasics();
    await userEvent.type(field("Dung tích / tên", 1), "50ml");
    await userEvent.type(field("Giá bán (₫)", 1), "100");
    await userEvent.type(field("SKU", 1), "DUP");
    await userEvent.click(screen.getByRole("button", { name: "Thêm sản phẩm" }));

    expect(await screen.findByText("SKU đã được sản phẩm khác dùng")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("SKU bị trùng");
    expect(nav.router.push).not.toHaveBeenCalled();
  });

  it("không cho lưu khi ảnh đang upload", async () => {
    vi.mocked(catalog.uploadImage).mockReturnValue(new Promise(() => {}));
    render(<ProductForm />);
    await userEvent.upload(screen.getByTestId("image-input"), [imageFile()]);
    expect(await screen.findByRole("button", { name: "Đang tải ảnh..." })).toBeDisabled();
  });

  it("giai đoạn 3: gửi loại da (theo thứ tự cố định), thành phần, cách dùng", async () => {
    vi.mocked(catalog.createProduct).mockResolvedValue({ _id: "p1" });
    render(<ProductForm />);
    await fillBasics();
    await userEvent.type(field("Dung tích / tên", 1), "30ml");
    await userEvent.type(field("Giá bán (₫)", 1), "260000");

    // bấm theo thứ tự ngược: body vẫn theo thứ tự SKIN_TYPES
    await userEvent.click(screen.getByRole("checkbox", { name: "Da hỗn hợp" }));
    await userEvent.click(screen.getByRole("checkbox", { name: "Da dầu" }));
    await userEvent.click(screen.getByRole("checkbox", { name: "Da khô" }));
    await userEvent.click(screen.getByRole("checkbox", { name: "Da khô" })); // bỏ chọn lại
    await userEvent.type(screen.getByLabelText("Thành phần"), "  Niacinamide, Zinc  ");
    await userEvent.type(screen.getByLabelText("Cách dùng"), "Thoa 2-3 giọt{Enter}sáng và tối");
    await userEvent.click(screen.getByRole("button", { name: "Thêm sản phẩm" }));

    await waitFor(() => expect(catalog.createProduct).toHaveBeenCalled());
    expect(vi.mocked(catalog.createProduct).mock.calls[0][0]).toMatchObject({
      skinTypes: ["dau", "hon-hop"],
      ingredients: "Niacinamide, Zinc",
      usage: "Thoa 2-3 giọt\nsáng và tối",
    });
  });

  it("chỉ cho xóa biến thể khi còn hơn 1", async () => {
    render(<ProductForm />);
    expect(screen.getByRole("button", { name: "Xóa biến thể 1" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "+ Thêm biến thể" }));
    expect(screen.getAllByTestId("variant-row")).toHaveLength(2);
    await userEvent.click(screen.getByRole("button", { name: "Xóa biến thể 1" }));
    expect(screen.getAllByTestId("variant-row")).toHaveLength(1);
  });
});

describe("ProductForm - sửa", () => {
  const product = {
    _id: "p1",
    name: "Toner",
    slug: "toner",
    description: "Mô tả",
    category: "c2",
    brand: { _id: "b1", name: "Klairs" },
    isActive: false,
    updatedAt: "2026-11-27T10:00:00.000Z",
    images: [img(1), img(2)],
    variants: [{ _id: "v1", name: "180ml", sku: "T-180", price: 345000, compareAtPrice: null, stock: 4 }],
  };

  it("điền sẵn dữ liệu, gửi update giữ _id biến thể", async () => {
    vi.mocked(catalog.updateProduct).mockResolvedValue(product);
    render(<ProductForm product={product} />);

    expect(screen.getByLabelText("Tên sản phẩm *")).toHaveValue("Toner");
    await waitFor(() => expect(screen.getByLabelText("Danh mục *")).toHaveValue("c2"));
    expect(screen.getByLabelText("Thương hiệu *")).toHaveValue("b1");
    expect(screen.getByLabelText(/Đang bán/)).not.toBeChecked();
    expect(screen.getAllByRole("button", { name: /Xóa ảnh/ })).toHaveLength(2);

    await userEvent.clear(field("Giá bán (₫)", 1));
    await userEvent.type(field("Giá bán (₫)", 1), "300000");
    await userEvent.click(screen.getByRole("button", { name: "Lưu thay đổi" }));

    await waitFor(() => expect(catalog.updateProduct).toHaveBeenCalled());
    const [id, body] = vi.mocked(catalog.updateProduct).mock.calls[0];
    expect(id).toBe("p1");
    expect(body.variants).toEqual([{ _id: "v1", name: "180ml", sku: "T-180", price: "300000", compareAtPrice: null, stock: "4" }]);
    expect(body.images).toEqual([img(1), img(2)]);
    expect(body.isActive).toBe(false);
    // Giai đoạn 4: gửi updatedAt để server chặn ghi đè tồn kho vừa bị đơn hàng trừ
    expect(body.updatedAt).toBe("2026-11-27T10:00:00.000Z");
    // Sản phẩm cũ (trước giai đoạn 3) chưa có các trường mới -> gửi giá trị rỗng, không lỗi
    expect(body).toMatchObject({ skinTypes: [], ingredients: "", usage: "" });
  });

  it("điền sẵn loại da, thành phần, cách dùng khi sửa", async () => {
    render(<ProductForm product={{ ...product, skinTypes: ["kho", "nhay-cam"], ingredients: "Aqua", usage: "Vỗ nhẹ" }} />);
    expect(screen.getByRole("checkbox", { name: "Da khô" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Da nhạy cảm" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Da dầu" })).not.toBeChecked();
    expect(screen.getByLabelText("Thành phần")).toHaveValue("Aqua");
    expect(screen.getByLabelText("Cách dùng")).toHaveValue("Vỗ nhẹ");
    await waitFor(() => expect(screen.getByLabelText("Danh mục *")).toHaveValue("c2"));
  });
});

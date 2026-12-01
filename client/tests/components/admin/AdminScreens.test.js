import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as catalog from "@/services/catalog.service";
import TaxonomyManager from "@/components/admin/TaxonomyManager";
import ProductTable from "@/components/admin/ProductTable";
import AdminSidebar, { isActiveLink } from "@/components/admin/AdminSidebar";
import AdminDashboard from "@/components/admin/AdminDashboard";
import { resetNav } from "../../helpers/navigation-mock";
import { apiError, stubObjectUrl } from "../../helpers/catalog-mock";

vi.mock("next/navigation", async () => (await import("../../helpers/navigation-mock")).navigationMock());
vi.mock("@/services/catalog.service", async () => (await import("../../helpers/catalog-mock")).catalogMock());
vi.mock("@/services/adminOrder.service", () => ({
  adminListOrders: vi.fn(async () => ({ total: 9, counts: { pending: 3, confirmed: 2, shipping: 1, delivered: 2, cancelled: 1 } })),
  adminGetStats: vi.fn(async () => (await import("../../helpers/stats-mock")).statsOf()),
}));

beforeEach(() => {
  stubObjectUrl();
  vi.spyOn(window, "confirm").mockReturnValue(true);
});

describe("AdminSidebar", () => {
  it("đánh dấu mục đang mở, kể cả trang con", () => {
    resetNav({ pathname: "/admin/products/abc/edit" });
    render(<AdminSidebar />);
    expect(screen.getByRole("link", { name: "Sản phẩm" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Tổng quan" })).not.toHaveAttribute("aria-current");
  });

  it("isActiveLink không nhầm /admin/brands-x với /admin/brands", () => {
    expect(isActiveLink("/admin/brands-x", { href: "/admin/brands" })).toBe(false);
    expect(isActiveLink("/admin", { href: "/admin", exact: true })).toBe(true);
  });
});

describe("AdminDashboard", () => {
  it("hiện số sản phẩm, danh mục, thương hiệu", async () => {
    vi.mocked(catalog.adminListProducts).mockImplementation(async ({ status }) => ({ total: status ? 2 : 42 }));
    vi.mocked(catalog.adminListCategories).mockResolvedValue([{}, {}]);
    vi.mocked(catalog.adminListBrands).mockResolvedValue([{}]);
    render(<AdminDashboard />);
    expect(await screen.findByText("42")).toBeInTheDocument();
    expect(screen.getByText("2 đang ẩn")).toBeInTheDocument();
    expect(screen.getByTestId("stat-categories")).toHaveTextContent("2");
    expect(screen.getByTestId("stat-brands")).toHaveTextContent("1");
    // Đơn chờ xác nhận: dẫn tới danh sách đơn đã lọc sẵn
    expect(screen.getByTestId("stat-pending-orders")).toHaveTextContent("3");
    expect(screen.getByRole("link", { name: /Đơn chờ xác nhận/ })).toHaveAttribute("href", "/admin/orders?status=pending");
  });
});

describe("TaxonomyManager", () => {
  const cats = [
    { _id: "c1", name: "Serum", slug: "serum", description: "", productCount: 3 },
    { _id: "c2", name: "Toner", slug: "toner", description: "x", productCount: 0 },
  ];

  it("liệt kê, thêm mới rồi tải lại danh sách", async () => {
    vi.mocked(catalog.adminListCategories).mockResolvedValueOnce(cats).mockResolvedValueOnce([...cats, { _id: "c3", name: "Mặt nạ", slug: "mat-na", productCount: 0 }]);
    vi.mocked(catalog.createCategory).mockResolvedValue({});
    render(<TaxonomyManager kind="category" />);

    expect(await screen.findByText("Serum")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Tên *"), "  Mặt nạ ");
    await userEvent.click(screen.getByRole("button", { name: "Thêm" }));

    expect(catalog.createCategory).toHaveBeenCalledWith({ name: "Mặt nạ", description: "" });
    expect(await screen.findByText("Mặt nạ")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Đã thêm danh mục");
  });

  it("tên trùng (409) hiện dưới ô Tên", async () => {
    vi.mocked(catalog.adminListCategories).mockResolvedValue(cats);
    vi.mocked(catalog.createCategory).mockRejectedValue(apiError(409, { message: "x", errors: { name: "Tên danh mục đã tồn tại" } }));
    render(<TaxonomyManager kind="category" />);
    await userEvent.type(screen.getByLabelText("Tên *"), "serum");
    await userEvent.click(screen.getByRole("button", { name: "Thêm" }));
    expect(await screen.findByText("Tên danh mục đã tồn tại")).toBeInTheDocument();
  });

  it("sửa: điền sẵn form, gửi update", async () => {
    vi.mocked(catalog.adminListCategories).mockResolvedValue(cats);
    vi.mocked(catalog.updateCategory).mockResolvedValue({});
    render(<TaxonomyManager kind="category" />);
    const row = (await screen.findByText("Toner")).closest("tr");
    await userEvent.click(within(row).getByRole("button", { name: "Sửa" }));
    expect(screen.getByLabelText("Tên *")).toHaveValue("Toner");
    await userEvent.click(screen.getByRole("button", { name: "Lưu" }));
    expect(catalog.updateCategory).toHaveBeenCalledWith("c2", { name: "Toner", description: "x" });
  });

  it("danh mục còn sản phẩm -> nút Xóa bị khóa; trống -> xóa được", async () => {
    vi.mocked(catalog.adminListCategories).mockResolvedValue(cats);
    vi.mocked(catalog.deleteCategory).mockResolvedValue();
    render(<TaxonomyManager kind="category" />);
    const serumRow = (await screen.findByText("Serum")).closest("tr");
    expect(within(serumRow).getByRole("button", { name: "Xóa" })).toBeDisabled();
    const tonerRow = screen.getByText("Toner").closest("tr");
    await userEvent.click(within(tonerRow).getByRole("button", { name: "Xóa" }));
    expect(catalog.deleteCategory).toHaveBeenCalledWith("c2");
  });

  it("thương hiệu có ô logo và gửi kèm logo", async () => {
    const logo = { url: "https://res.cloudinary.com/x/cosmetics-shop/l.png", publicId: "cosmetics-shop/l" };
    vi.mocked(catalog.adminListBrands).mockResolvedValue([{ _id: "b1", name: "Dior", slug: "dior", logo, productCount: 0 }]);
    vi.mocked(catalog.updateBrand).mockResolvedValue({});
    render(<TaxonomyManager kind="brand" />);
    const row = (await screen.findByText("Dior")).closest("tr");
    await userEvent.click(within(row).getByRole("button", { name: "Sửa" }));
    expect(screen.getByText("Logo")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Lưu" }));
    expect(catalog.updateBrand).toHaveBeenCalledWith("b1", { name: "Dior", description: "", logo });
  });
});

describe("ProductTable", () => {
  const product = (over) => ({
    _id: "p1",
    name: "Serum A",
    brand: { name: "Klairs" },
    category: { name: "Serum" },
    variants: [{ name: "30ml" }, { name: "60ml" }],
    images: [],
    minPrice: 100000,
    maxPrice: 200000,
    totalStock: 0,
    isActive: true,
    ...over,
  });

  it("hiện danh sách, tìm kiếm và lọc gửi đúng query", async () => {
    vi.mocked(catalog.adminListProducts).mockResolvedValue({ items: [product()], total: 1, page: 1, totalPages: 1 });
    render(<ProductTable />);
    expect(await screen.findByText("Serum A")).toBeInTheDocument();
    expect(screen.getByText("2 biến thể: 30ml, 60ml")).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText("Tìm sản phẩm"), "kem chong nang");
    await userEvent.click(screen.getByRole("button", { name: "Tìm" }));
    await userEvent.selectOptions(screen.getByLabelText("Lọc trạng thái"), "inactive");
    await waitFor(() =>
      expect(catalog.adminListProducts).toHaveBeenLastCalledWith({ q: "kem chong nang", status: "inactive", page: 1, limit: 20 })
    );
  });

  it("bấm trạng thái -> ẩn sản phẩm", async () => {
    vi.mocked(catalog.adminListProducts).mockResolvedValue({ items: [product()], total: 1, page: 1, totalPages: 1 });
    vi.mocked(catalog.setProductStatus).mockResolvedValue(product({ isActive: false }));
    render(<ProductTable />);
    await userEvent.click(await screen.findByRole("button", { name: "Đang bán" }));
    expect(catalog.setProductStatus).toHaveBeenCalledWith("p1", false);
    expect(await screen.findByRole("button", { name: "Đang ẩn" })).toBeInTheDocument();
  });

  it("xóa có xác nhận rồi tải lại", async () => {
    vi.mocked(catalog.adminListProducts)
      .mockResolvedValueOnce({ items: [product()], total: 1, page: 1, totalPages: 1 })
      .mockResolvedValueOnce({ items: [], total: 0, page: 1, totalPages: 0 });
    vi.mocked(catalog.deleteProduct).mockResolvedValue();
    render(<ProductTable />);
    await userEvent.click(await screen.findByRole("button", { name: "Xóa" }));
    expect(window.confirm).toHaveBeenCalled();
    expect(catalog.deleteProduct).toHaveBeenCalledWith("p1");
    expect(await screen.findByText("Không có sản phẩm nào")).toBeInTheDocument();
  });

  it("phân trang", async () => {
    vi.mocked(catalog.adminListProducts).mockImplementation(async ({ page }) => ({
      items: [product({ name: `Trang ${page}` })], total: 40, page, totalPages: 2,
    }));
    render(<ProductTable />);
    await userEvent.click(await screen.findByRole("button", { name: "Sau →" }));
    expect(await screen.findByText("Trang 2")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sau →" })).toBeDisabled();
  });
});

import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { nav } from "../../helpers/navigation-mock";
import ProductCard from "@/components/shop/ProductCard";
import ProductPurchase from "@/components/shop/ProductPurchase";
import ProductTabs from "@/components/shop/ProductTabs";
import ProductGallery from "@/components/shop/ProductGallery";
import FilterSidebar from "@/components/shop/FilterSidebar";
import SortSelect from "@/components/shop/SortSelect";
import Pagination from "@/components/shop/Pagination";
import { parseFilters } from "@/lib/catalog";

vi.mock("next/navigation", async () => (await import("../../helpers/navigation-mock")).navigationMock());
// next/form cần router của App Router; trong test thay bằng <form> thường (cùng thuộc tính)
vi.mock("next/form", () => ({ default: ({ children, ...props }) => <form {...props}>{children}</form> }));

const img = (n) => ({ url: `https://res.cloudinary.com/demo/image/upload/v1/shop/${n}.jpg`, publicId: `shop/${n}` });

const product = {
  _id: "p1",
  name: "Nước tẩy trang Sensibio H2O",
  slug: "nuoc-tay-trang-sensibio-h2o",
  brand: { name: "Bioderma", slug: "bioderma" },
  images: [img(1), img(2), img(3)],
  minPrice: 165000,
  maxPrice: 495000,
  totalStock: 40,
  soldCount: 1234,
  description: "Dòng 1\nDòng 2",
  ingredients: "Aqua, Glycerin",
  usage: "",
  variants: [
    { _id: "v1", name: "100ml", sku: "SENS-100", price: 165000, stock: 0 },
    { _id: "v2", name: "250ml", sku: "SENS-250", price: 315000, stock: 5 },
    { _id: "v3", name: "500ml", sku: "SENS-500", price: 495000, compareAtPrice: 550000, stock: 35 },
  ],
};

describe("ProductCard", () => {
  it("link tới trang chi tiết, thương hiệu, giá 'Từ', nhãn giảm giá, số đã bán", () => {
    render(<ProductCard product={product} />);
    const card = screen.getByTestId("product-card");
    expect(card).toHaveAttribute("href", "/products/nuoc-tay-trang-sensibio-h2o");
    expect(card).toHaveTextContent("Bioderma");
    expect(card).toHaveTextContent(/Từ\s*165\.000/);
    expect(card).toHaveTextContent("-10%");
    expect(card).toHaveTextContent("Đã bán 1.234");
    expect(card).not.toHaveTextContent("Hết hàng");
  });

  it("một mức giá: không có chữ 'Từ'; hết hàng: có nhãn", () => {
    render(<ProductCard product={{ ...product, minPrice: 100000, maxPrice: 100000, totalStock: 0, variants: [] }} />);
    const card = screen.getByTestId("product-card");
    expect(card).not.toHaveTextContent("Từ");
    expect(card).toHaveTextContent("Hết hàng");
  });
});

describe("ProductPurchase (chọn biến thể)", () => {
  it("chọn sẵn biến thể còn hàng đầu tiên; đổi biến thể -> đổi giá, giá gốc, % giảm, tồn kho, SKU", async () => {
    render(<ProductPurchase product={product} />);
    // 100ml hết hàng -> chọn sẵn 250ml
    expect(screen.getByRole("radio", { name: "250ml" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByTestId("price")).toHaveTextContent("315.000");
    expect(screen.getByTestId("stock")).toHaveTextContent("Chỉ còn 5 sản phẩm");
    expect(screen.getByTestId("sku")).toHaveTextContent("SENS-250");
    expect(screen.queryByTestId("compare-price")).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("radio", { name: "500ml" }));
    expect(screen.getByTestId("price")).toHaveTextContent("495.000");
    expect(screen.getByTestId("compare-price")).toHaveTextContent("550.000");
    expect(screen.getByTestId("price-box")).toHaveTextContent("-10%");
    expect(screen.getByTestId("stock")).toHaveTextContent("Còn hàng");
    expect(screen.getByTestId("sku")).toHaveTextContent("SENS-500");

    await userEvent.click(screen.getByRole("radio", { name: "100ml" }));
    expect(screen.getByTestId("stock")).toHaveTextContent("Hết hàng");
    expect(screen.getByRole("radio", { name: "100ml" })).toHaveAttribute("aria-checked", "true");
  });
});

describe("ProductTabs", () => {
  it("3 tab Mô tả / Thành phần / Cách dùng; bấm đổi tab; giữ xuống dòng; trống -> 'Đang cập nhật'", async () => {
    render(<ProductTabs product={product} />);
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Mô tả", "Thành phần", "Cách dùng"]);
    expect(screen.getByRole("tabpanel")).toHaveTextContent("Dòng 1 Dòng 2");
    expect(screen.getByRole("tabpanel")).toHaveClass("whitespace-pre-line");

    await userEvent.click(screen.getByRole("tab", { name: "Thành phần" }));
    expect(screen.getByRole("tab", { name: "Thành phần" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel")).toHaveTextContent("Aqua, Glycerin");

    await userEvent.click(screen.getByRole("tab", { name: "Cách dùng" }));
    expect(screen.getByRole("tabpanel")).toHaveTextContent("Đang cập nhật.");
  });

  it("bàn phím: → ← Home End (vòng lại)", async () => {
    render(<ProductTabs product={product} />);
    screen.getByRole("tab", { name: "Mô tả" }).focus();
    await userEvent.keyboard("{ArrowLeft}");
    expect(screen.getByRole("tab", { name: "Cách dùng" })).toHaveFocus();
    await userEvent.keyboard("{Home}");
    expect(screen.getByRole("tab", { name: "Mô tả" })).toHaveAttribute("aria-selected", "true");
    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { name: "Thành phần" })).toHaveFocus();
  });
});

describe("ProductGallery", () => {
  it("bấm ảnh nhỏ / mũi tên đổi ảnh lớn, vòng lại từ đầu", async () => {
    render(<ProductGallery images={product.images} name="Sensibio" />);
    expect(screen.getByAltText("Sensibio - ảnh 1/3")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Xem ảnh 3" }));
    expect(screen.getByAltText("Sensibio - ảnh 3/3")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Xem ảnh 3" })).toHaveAttribute("aria-current", "true");
    await userEvent.click(screen.getByRole("button", { name: "Ảnh sau" }));
    expect(screen.getByAltText("Sensibio - ảnh 1/3")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Ảnh trước" }));
    expect(screen.getByAltText("Sensibio - ảnh 3/3")).toBeInTheDocument();
  });

  it("không có ảnh / 1 ảnh: không có mũi tên, không có dãy ảnh nhỏ", () => {
    const { rerender } = render(<ProductGallery images={[]} name="X" />);
    expect(screen.getByText("Chưa có ảnh")).toBeInTheDocument();
    rerender(<ProductGallery images={[img(1)]} name="X" />);
    expect(screen.queryByRole("button", { name: "Ảnh sau" })).not.toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Chọn ảnh" })).not.toBeInTheDocument();
  });
});

describe("FilterSidebar (bộ lọc gắn lên URL)", () => {
  const categories = [
    { _id: "c1", name: "Serum", slug: "serum" },
    { _id: "c2", name: "Toner", slug: "toner" },
  ];
  const brands = [
    { _id: "b1", name: "Cocoon", slug: "cocoon" },
    { _id: "b2", name: "Klairs", slug: "klairs" },
  ];

  it("chưa lọc: bấm Cocoon -> ?brand=cocoon; bấm Da dầu -> ?skin=dau", () => {
    render(<FilterSidebar filters={parseFilters({})} categories={categories} brands={brands} />);
    expect(screen.getByTestId("filter-brand-cocoon")).toHaveAttribute("href", "/products?brand=cocoon");
    expect(screen.getByTestId("filter-skin-dau")).toHaveAttribute("href", "/products?skin=dau");
    expect(screen.queryByRole("link", { name: "Xóa tất cả" })).not.toBeInTheDocument();
  });

  it("đang lọc ?brand=cocoon&skin=dau&sort=price-asc&page=2: bật/tắt giữ bộ lọc khác, về trang 1", () => {
    const filters = parseFilters({ brand: "cocoon", skin: "dau", sort: "price-asc", page: "2" });
    render(<FilterSidebar filters={filters} categories={categories} brands={brands} />);

    // Cocoon đang bật -> link bỏ Cocoon; Klairs -> thêm Klairs
    expect(screen.getByTestId("filter-brand-cocoon")).toHaveAttribute("aria-current", "true");
    expect(screen.getByTestId("filter-brand-cocoon")).toHaveAttribute("href", "/products?skin=dau&sort=price-asc");
    expect(screen.getByTestId("filter-brand-klairs")).toHaveAttribute(
      "href",
      "/products?brand=cocoon,klairs&skin=dau&sort=price-asc"
    );
    expect(screen.getByTestId("filter-skin-dau")).toHaveAttribute("href", "/products?brand=cocoon&sort=price-asc");
    expect(screen.getByTestId("filter-category-serum")).toHaveAttribute(
      "href",
      "/products?category=serum&brand=cocoon&skin=dau&sort=price-asc"
    );
    // Xóa tất cả: giữ cách sắp xếp
    expect(screen.getByRole("link", { name: "Xóa tất cả" })).toHaveAttribute("href", "/products?sort=price-asc");
  });

  it("danh mục chọn một: bấm lại danh mục đang chọn thì bỏ chọn", () => {
    render(<FilterSidebar filters={parseFilters({ category: "serum" })} categories={categories} brands={brands} />);
    expect(screen.getByTestId("filter-category-serum")).toHaveAttribute("href", "/products");
    expect(screen.getByTestId("filter-category-toner")).toHaveAttribute("href", "/products?category=toner");
  });

  it("khoảng giá: mức có sẵn bật/tắt; form tự nhập giữ bộ lọc khác bằng input ẩn", () => {
    const filters = parseFilters({ brand: "cocoon,klairs", maxPrice: "200000", sort: "best-selling" });
    render(<FilterSidebar filters={filters} categories={categories} brands={brands} />);
    const under200 = screen.getByRole("link", { name: "Dưới 200.000 ₫" });
    expect(under200).toHaveAttribute("aria-current", "true");
    expect(under200).toHaveAttribute("href", "/products?brand=cocoon,klairs&sort=best-selling");

    const form = screen.getByRole("form", { name: "Khoảng giá tự chọn" });
    expect(form).toHaveAttribute("action", "/products");
    const hidden = Object.fromEntries([...form.querySelectorAll('input[type="hidden"]')].map((i) => [i.name, i.value]));
    expect(hidden).toEqual({ brand: "cocoon,klairs", sort: "best-selling" });
    expect(within(form).getByLabelText("Giá đến")).toHaveValue(200000);
  });
});

describe("SortSelect / Pagination", () => {
  it("đổi sắp xếp -> router.push URL mới, giữ bộ lọc, về trang 1", async () => {
    render(<SortSelect filters={parseFilters({ brand: "cocoon", page: "3" })} />);
    await userEvent.selectOptions(screen.getByLabelText("Sắp xếp"), "best-selling");
    expect(nav.router.push).toHaveBeenCalledWith("/products?brand=cocoon&sort=best-selling", { scroll: false });
  });

  it("phân trang: giữ bộ lọc, đánh dấu trang hiện tại; 1 trang thì không hiện", () => {
    const filters = parseFilters({ skin: "dau", page: "2" });
    const { rerender } = render(<Pagination filters={filters} page={2} totalPages={3} />);
    const nav_ = screen.getByRole("navigation", { name: "Phân trang" });
    expect(within(nav_).getByRole("link", { name: "2" })).toHaveAttribute("aria-current", "page");
    expect(within(nav_).getByRole("link", { name: "3" })).toHaveAttribute("href", "/products?skin=dau&page=3");
    expect(within(nav_).getByRole("link", { name: "← Trước" })).toHaveAttribute("href", "/products?skin=dau");
    rerender(<Pagination filters={filters} page={1} totalPages={1} />);
    expect(screen.queryByRole("navigation", { name: "Phân trang" })).not.toBeInTheDocument();
  });
});

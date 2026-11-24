import { describe, expect, it } from "vitest";
import {
  defaultVariant,
  discountPercent,
  hasActiveFilters,
  isPriceRangeActive,
  listUrl,
  maxDiscount,
  parseFilters,
  stockStatus,
  toQueryString,
  toggleIn,
} from "@/lib/catalog";
import { pageItems } from "@/components/shop/Pagination";
import { activeChips } from "@/components/shop/ActiveFilters";

const EMPTY = parseFilters({});

describe("parseFilters (đọc bộ lọc từ URL)", () => {
  it("mặc định", () => {
    expect(EMPTY).toEqual({
      q: "", category: "", brand: [], skin: [], minPrice: null, maxPrice: null, sort: "newest", page: 1,
    });
  });

  it("ví dụ trong yêu cầu: ?brand=cocoon&skin=dau", () => {
    expect(parseFilters({ brand: "cocoon", skin: "dau" })).toMatchObject({ brand: ["cocoon"], skin: ["dau"] });
  });

  it("nhiều giá trị (dấu phẩy hoặc lặp tham số), chữ thường, bỏ trùng; loại da lạ bị bỏ", () => {
    expect(parseFilters({ brand: "Cocoon,klairs,cocoon", skin: ["dau", "xyz,kho"] })).toMatchObject({
      brand: ["cocoon", "klairs"],
      skin: ["dau", "kho"],
    });
  });

  it("giá, trang, sort sai -> bỏ qua / mặc định", () => {
    expect(parseFilters({ minPrice: "abc", maxPrice: "-1", page: "0", sort: "evil" })).toMatchObject({
      minPrice: null, maxPrice: null, page: 1, sort: "newest",
    });
    expect(parseFilters({ minPrice: "100000", page: "3", sort: "best-selling" })).toMatchObject({
      minPrice: 100000, page: 3, sort: "best-selling",
    });
  });

  it("q bị cắt 100 ký tự, trim", () => {
    expect(parseFilters({ q: `  ${"a".repeat(150)}` }).q).toHaveLength(100);
  });
});

describe("toQueryString / listUrl (tạo URL)", () => {
  it("bỏ giá trị trống / mặc định, giữ thứ tự cố định, dấu phẩy không bị mã hóa", () => {
    const f = { ...EMPTY, skin: ["dau"], brand: ["cocoon", "klairs"], sort: "newest", page: 1 };
    expect(toQueryString(f)).toBe("brand=cocoon,klairs&skin=dau");
  });

  it("mã hóa từ khóa tìm kiếm", () => {
    expect(toQueryString({ ...EMPTY, q: "kem & sữa" })).toBe("q=kem%20%26%20s%E1%BB%AFa");
  });

  it("đổi bộ lọc thì về trang 1; không còn bộ lọc -> /products", () => {
    const f = { ...EMPTY, brand: ["cocoon"], page: 3 };
    expect(listUrl(f, { skin: ["dau"] })).toBe("/products?brand=cocoon&skin=dau");
    expect(listUrl(f, { page: 2 })).toBe("/products?brand=cocoon&page=2");
    expect(listUrl(EMPTY)).toBe("/products");
    expect(listUrl({ brand: [], skin: [] }, { sort: "best-selling" })).toBe("/products?sort=best-selling");
  });

  it("toggleIn bật / tắt", () => {
    expect(toggleIn(["a"], "b")).toEqual(["a", "b"]);
    expect(toggleIn(["a", "b"], "a")).toEqual(["b"]);
  });

  it("hasActiveFilters không tính sort / page", () => {
    expect(hasActiveFilters({ ...EMPTY, sort: "price-asc", page: 2 })).toBe(false);
    expect(hasActiveFilters({ ...EMPTY, minPrice: 0 })).toBe(true);
  });

  it("isPriceRangeActive", () => {
    expect(isPriceRangeActive({ minPrice: null, maxPrice: 200000 }, { maxPrice: 200000 })).toBe(true);
    expect(isPriceRangeActive({ minPrice: 0, maxPrice: 200000 }, { maxPrice: 200000 })).toBe(false);
  });
});

describe("giá, giảm giá, tồn kho", () => {
  it("discountPercent / maxDiscount", () => {
    expect(discountPercent({ price: 495000, compareAtPrice: 550000 })).toBe(10);
    expect(discountPercent({ price: 100, compareAtPrice: null })).toBe(0);
    expect(discountPercent({ price: 100, compareAtPrice: 90 })).toBe(0);
    expect(maxDiscount({ variants: [{ price: 100 }, { price: 75, compareAtPrice: 100 }] })).toBe(25);
    expect(maxDiscount({})).toBe(0);
  });

  it("defaultVariant: biến thể còn hàng đầu tiên, hết cả thì biến thể đầu", () => {
    expect(defaultVariant({ variants: [{ _id: "a", stock: 0 }, { _id: "b", stock: 3 }] })._id).toBe("b");
    expect(defaultVariant({ variants: [{ _id: "a", stock: 0 }] })._id).toBe("a");
    expect(defaultVariant({ variants: [] })).toBeNull();
  });

  it("stockStatus", () => {
    expect(stockStatus(0)).toEqual({ tone: "out", label: "Hết hàng" });
    expect(stockStatus(3)).toEqual({ tone: "low", label: "Chỉ còn 3 sản phẩm" });
    expect(stockStatus(50).label).toBe("Còn hàng");
  });
});

describe("phân trang, chip bộ lọc", () => {
  it("pageItems: đầu, cuối, quanh trang hiện tại, dấu …", () => {
    expect(pageItems(1, 1)).toEqual([1]);
    expect(pageItems(1, 4)).toEqual([1, 2, "…", 4]);
    expect(pageItems(5, 10)).toEqual([1, "…", 4, 5, 6, "…", 10]);
    expect(pageItems(10, 10)).toEqual([1, "…", 9, 10]);
  });

  it("activeChips: tên thật của danh mục / thương hiệu, link bỏ từng bộ lọc", () => {
    const f = { ...EMPTY, q: "serum", category: "serum", brand: ["cocoon", "klairs"], skin: ["dau"], minPrice: 100000 };
    const chips = activeChips(f, {
      categories: [{ slug: "serum", name: "Serum" }],
      brands: [{ slug: "cocoon", name: "Cocoon" }],
    });
    expect(chips.map((c) => c.label)).toEqual(['"serum"', "Serum", "Cocoon", "klairs", "Da dầu", expect.stringMatching(/^Từ 100\.000/)]);
    expect(chips.find((c) => c.key === "brand-cocoon").href).toBe("/products?q=serum&category=serum&brand=klairs&skin=dau&minPrice=100000");
    expect(chips.find((c) => c.key === "price").href).not.toContain("Price");
  });
});

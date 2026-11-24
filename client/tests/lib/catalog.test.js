import { describe, expect, it } from "vitest";
import { checkImageFile, validateProductForm, MAX_IMAGE_SIZE } from "@/lib/validators";
import { formatBytes, formatPrice, formatPriceRange } from "@/lib/format";
import { emptyVariant, rowToVariant, variantToRow } from "@/components/admin/VariantsEditor";

const row = (over = {}) => ({ ...emptyVariant(), name: "50ml", price: "250000", ...over });
const form = (over = {}) => ({ name: "Serum", category: "c1", brand: "b1", variants: [row()], ...over });

describe("validateProductForm", () => {
  it("form hợp lệ -> không lỗi", () => {
    expect(validateProductForm(form())).toEqual({});
  });

  it("thiếu tên, danh mục, thương hiệu, biến thể", () => {
    const errors = validateProductForm({ name: " ", category: "", brand: "", variants: [] });
    expect(Object.keys(errors).sort()).toEqual(["brand", "category", "name", "variants"]);
  });

  it("lỗi biến thể theo key giống server", () => {
    const errors = validateProductForm(
      form({
        variants: [
          row({ name: "", price: "" }),
          row({ name: "50ML", price: "1.5", stock: "-1" }),
          row({ name: "100ml", price: "500", compareAtPrice: "400" }),
        ],
      })
    );
    expect(errors["variants.0.name"]).toBeDefined();
    expect(errors["variants.0.price"]).toBeDefined();
    expect(errors["variants.1.price"]).toMatch(/số nguyên/);
    expect(errors["variants.1.stock"]).toBeDefined();
    expect(errors["variants.2.compareAtPrice"]).toMatch(/lớn hơn/);
  });

  it("trùng tên biến thể không phân biệt hoa thường", () => {
    const errors = validateProductForm(form({ variants: [row(), row({ name: "50ML" })] }));
    expect(errors["variants.1.name"]).toMatch(/trùng/);
  });
});

describe("checkImageFile", () => {
  it("chỉ nhận ảnh <= 5MB", () => {
    expect(checkImageFile({ name: "a.png", type: "image/png", size: 100 })).toBeNull();
    expect(checkImageFile({ name: "a.gif", type: "image/gif", size: 100 })).toMatch(/JPG/);
    expect(checkImageFile({ name: "a.jpg", type: "image/jpeg", size: MAX_IMAGE_SIZE + 1 })).toMatch(/5MB/);
  });
});

describe("format", () => {
  it("định dạng VND và khoảng giá", () => {
    expect(formatPrice(365000)).toMatch(/365\.000\s₫/);
    expect(formatPrice(undefined)).toBe("—");
    expect(formatPriceRange(1000, 1000)).toBe(formatPrice(1000));
    expect(formatPriceRange(1000, 2000)).toBe(`${formatPrice(1000)} – ${formatPrice(2000)}`);
  });

  it("định dạng dung lượng", () => {
    expect(formatBytes(500)).toBe("500 B");
    expect(formatBytes(1536)).toBe("1,5 KB");
    expect(formatBytes(2.5 * 1024 * 1024)).toBe("2,5 MB");
    expect(formatBytes(-1)).toBe("—");
    expect(formatBytes(undefined)).toBe("—");
  });
});

describe("chuyển đổi biến thể form <-> API", () => {
  it("giữ _id, bỏ key, chuỗi rỗng -> null/0", () => {
    const fromApi = { _id: "v1", name: "50ml", sku: "A-50", price: 100, compareAtPrice: null, stock: 3 };
    const r = variantToRow(fromApi);
    expect(r).toMatchObject({ key: "v1", price: 100, compareAtPrice: "" });
    expect(rowToVariant(r)).toEqual({ _id: "v1", name: "50ml", sku: "A-50", price: "100", compareAtPrice: null, stock: "3" });
    expect(rowToVariant(row({ stock: "" }))).not.toHaveProperty("_id");
    expect(rowToVariant(row({ stock: "" })).stock).toBe(0);
  });
});

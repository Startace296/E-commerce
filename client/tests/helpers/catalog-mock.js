import { vi } from "vitest";

// Mock cho "@/services/catalog.service": mỗi hàm là vi.fn, từng test tự đặt giá trị trả về.
export const catalogMock = () => ({
  adminListCategories: vi.fn(),
  createCategory: vi.fn(),
  updateCategory: vi.fn(),
  deleteCategory: vi.fn(),
  adminListBrands: vi.fn(),
  createBrand: vi.fn(),
  updateBrand: vi.fn(),
  deleteBrand: vi.fn(),
  adminListProducts: vi.fn(),
  adminGetProduct: vi.fn(),
  createProduct: vi.fn(),
  updateProduct: vi.fn(),
  setProductStatus: vi.fn(),
  deleteProduct: vi.fn(),
  uploadImage: vi.fn(),
  deleteUploadedImage: vi.fn(),
  previewOrphanImages: vi.fn(),
  cleanupOrphanImages: vi.fn(),
});

// jsdom không có URL.createObjectURL (dùng để xem trước ảnh trước khi upload)
export function stubObjectUrl() {
  let n = 0;
  URL.createObjectURL = vi.fn(() => `blob:preview-${++n}`);
  URL.revokeObjectURL = vi.fn();
}

export const imageFile = (name = "a.png", type = "image/png", size = 1000) =>
  new File([new Uint8Array(size)], name, { type });

// Lỗi axios giả
export const apiError = (status, data) => Object.assign(new Error(`HTTP ${status}`), { response: { status, data } });

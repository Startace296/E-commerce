import api from "@/lib/api";

// ---------- Danh mục ----------
export async function adminListCategories() {
  const { data } = await api.get("/admin/categories");
  return data.categories;
}
export async function createCategory(body) {
  const { data } = await api.post("/admin/categories", body);
  return data.category;
}
export async function updateCategory(id, body) {
  const { data } = await api.put(`/admin/categories/${id}`, body);
  return data.category;
}
export async function deleteCategory(id) {
  await api.delete(`/admin/categories/${id}`);
}

// ---------- Thương hiệu ----------
export async function adminListBrands() {
  const { data } = await api.get("/admin/brands");
  return data.brands;
}
export async function createBrand(body) {
  const { data } = await api.post("/admin/brands", body);
  return data.brand;
}
export async function updateBrand(id, body) {
  const { data } = await api.put(`/admin/brands/${id}`, body);
  return data.brand;
}
export async function deleteBrand(id) {
  await api.delete(`/admin/brands/${id}`);
}

// ---------- Sản phẩm ----------
// params: { page, limit, q, status, category, brand, sort } -> { items, page, total, totalPages }
export async function adminListProducts(params = {}) {
  const { data } = await api.get("/admin/products", { params });
  return data;
}
export async function adminGetProduct(id) {
  const { data } = await api.get(`/admin/products/${id}`);
  return data.product;
}
export async function createProduct(body) {
  const { data } = await api.post("/admin/products", body);
  return data.product;
}
export async function updateProduct(id, body) {
  const { data } = await api.put(`/admin/products/${id}`, body);
  return data.product;
}
export async function setProductStatus(id, isActive) {
  const { data } = await api.patch(`/admin/products/${id}/status`, { isActive });
  return data.product;
}
export async function deleteProduct(id) {
  await api.delete(`/admin/products/${id}`);
}

// ---------- Ảnh ----------
// Upload 1 ảnh -> { url, publicId }. onProgress(0..100) để hiện tiến độ.
export async function uploadImage(file, onProgress) {
  const form = new FormData();
  form.append("image", file);
  const { data } = await api.post("/admin/uploads/images", form, {
    onUploadProgress: (e) => {
      if (onProgress && e.total) onProgress(Math.round((e.loaded / e.total) * 100));
    },
  });
  return data.image;
}

// Dọn ảnh vừa upload nhưng bị bỏ khỏi form trước khi lưu (server không xóa ảnh đang được dùng)
export async function deleteUploadedImage(publicId) {
  await api.delete("/admin/uploads/images", { data: { publicId } });
}

// ---------- Dọn ảnh mồ côi ----------
// Xem trước ảnh trên Cloudinary không còn sản phẩm / thương hiệu nào dùng (không xóa gì)
export async function previewOrphanImages() {
  const { data } = await api.get("/admin/maintenance/orphan-images");
  return data;
}

// Xóa đúng các ảnh đã xem trước. Server kiểm tra lại: ảnh vừa được dùng sẽ nằm trong `skipped`.
export async function cleanupOrphanImages(publicIds, { force = false } = {}) {
  const { data } = await api.post("/admin/maintenance/orphan-images/cleanup", { publicIds, force });
  return data;
}

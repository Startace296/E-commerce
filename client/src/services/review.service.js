import api from "@/lib/api";

// Đánh giá sản phẩm: xem công khai; viết / sửa / xóa cần đăng nhập và đã nhận hàng.

// -> { items, page, totalPages, total, summary: { average, count, distribution, withImages } }
export async function listReviews(slug, params = {}) {
  const { data } = await api.get(`/products/${encodeURIComponent(slug)}/reviews`, { params });
  return data;
}
// -> { canReview, review, reason }
export async function getMyReview(slug) {
  const { data } = await api.get(`/products/${encodeURIComponent(slug)}/reviews/me`);
  return data;
}
export async function createReview(slug, body) {
  const { data } = await api.post(`/products/${encodeURIComponent(slug)}/reviews`, body);
  return data.review;
}
export async function updateReview(id, body) {
  const { data } = await api.put(`/reviews/${id}`, body);
  return data.review;
}
export async function deleteReview(id) {
  await api.delete(`/reviews/${id}`);
}
// Ảnh kèm đánh giá -> { url, publicId }
export async function uploadReviewImage(file) {
  const form = new FormData();
  form.append("image", file);
  const { data } = await api.post("/reviews/images", form);
  return data.image;
}

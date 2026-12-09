import { env } from '../../config/env.js';
import { MAX_REVIEW_IMAGES, MAX_REVIEW_TEXT } from '../../models/catalog/Review.js';

const str = (v) => (typeof v === 'string' ? v.trim() : '');

// Ảnh đánh giá: chỉ nhận ảnh khách vừa upload qua /api/reviews/images (thư mục reviews của shop),
// không cho trỏ tới ảnh sản phẩm hay ảnh ngoài.
export const reviewFolder = () => `${env.cloudinary.folder}/reviews/`;
const isReviewImage = (img) =>
  img &&
  typeof img.publicId === 'string' &&
  img.publicId.startsWith(reviewFolder()) &&
  typeof img.url === 'string' &&
  img.url.startsWith('https://res.cloudinary.com/') &&
  img.url.includes(img.publicId);

/** POST /api/products/:slug/reviews, PUT /api/reviews/:id { rating (1-5), comment?, images? } */
export function validateReview(body = {}) {
  const errors = {};
  const rating = body.rating;
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) errors.rating = 'Vui lòng chọn từ 1 đến 5 sao';

  const comment = str(body.comment);
  if (comment.length > MAX_REVIEW_TEXT) errors.comment = `Nhận xét tối đa ${MAX_REVIEW_TEXT} ký tự`;

  const raw = body.images ?? [];
  let images = [];
  if (!Array.isArray(raw)) errors.images = 'Ảnh không hợp lệ';
  else if (raw.length > MAX_REVIEW_IMAGES) errors.images = `Tối đa ${MAX_REVIEW_IMAGES} ảnh`;
  else if (!raw.every(isReviewImage)) errors.images = 'Ảnh không hợp lệ';
  else images = raw.map(({ url, publicId }) => ({ url, publicId }));

  return { errors, data: { rating, comment, images } };
}

// PATCH /api/admin/reviews/:id/visibility { hidden, reason? }
export function validateReviewVisibility(body = {}) {
  const errors = {};
  if (typeof body.hidden !== 'boolean') errors.hidden = 'hidden phải là true hoặc false';
  const reason = str(body.reason);
  if (reason.length > 300) errors.reason = 'Lý do tối đa 300 ký tự';
  return { errors, data: { hidden: body.hidden, reason } };
}

// PUT /api/admin/reviews/:id/reply { text } (rỗng = xóa câu trả lời)
export function validateReviewReply(body = {}) {
  const text = str(body.text);
  if (text.length > MAX_REVIEW_TEXT) return { errors: { text: `Câu trả lời tối đa ${MAX_REVIEW_TEXT} ký tự` }, data: {} };
  return { errors: {}, data: { text } };
}

// GET /api/products/:slug/reviews?page=&limit=&rating=&withImages=1 : giá trị lạ -> mặc định
export function parseReviewQuery(query = {}, { maxLimit = 20, defaultLimit = 10 } = {}) {
  const int = (v) => Number.parseInt(v, 10);
  const page = int(query.page) > 0 ? Math.min(int(query.page), 10_000) : 1;
  const limit = int(query.limit) > 0 ? Math.min(int(query.limit), maxLimit) : defaultLimit;
  const rating = [1, 2, 3, 4, 5].includes(int(query.rating)) ? int(query.rating) : null;
  return { page, limit, rating, withImages: query.withImages === '1' || query.withImages === 'true' };
}

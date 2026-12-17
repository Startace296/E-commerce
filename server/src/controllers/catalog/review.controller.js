import * as reviews from '../../services/catalog/review.service.js';
import { TAGS, notifyStorefront } from '../../services/catalog/storefront.service.js';
import { uploadImage } from '../../services/media/cloudinary.service.js';
import { sendReviewReplyEmail } from '../../services/mail/orderMail.service.js';
import { parseReviewQuery } from '../../validators/catalog/review.validator.js';
import AppError from '../../utils/AppError.js';
import { reportError } from '../../utils/monitoring.js';

// Điểm trung bình hiện trên thẻ / trang sản phẩm (đã cache) -> báo trang khách cập nhật
const refreshStorefront = () => notifyStorefront(TAGS.product);

export async function listProductReviews(req, res) {
  res.json(await reviews.listProductReviews(req.params.slug, parseReviewQuery(req.query)));
}

export async function myReview(req, res) {
  res.json(await reviews.myReviewState(req.user._id, req.params.slug));
}

export async function createReview(req, res) {
  const review = await reviews.createReview(req.user._id, req.params.slug, req.body);
  await refreshStorefront();
  res.status(201).json({ review });
}

export async function updateReview(req, res) {
  const review = await reviews.updateReview(req.user._id, req.params.id, req.body);
  await refreshStorefront();
  res.json({ review });
}

export async function deleteReview(req, res) {
  await reviews.deleteReview(req.user._id, req.params.id);
  await refreshStorefront();
  res.status(204).end();
}

// Ảnh chỉ gắn vào đánh giá khi khách bấm Gửi; ảnh bỏ dở được job dọn ảnh mồ côi xóa sau.
export async function uploadReviewImage(req, res) {
  try {
    res.status(201).json({ image: await uploadImage(req.file.buffer, { subfolder: 'reviews', maxSize: 1200 }) });
  } catch (err) {
    if (err?.http_code === 400) throw new AppError('File không phải ảnh hợp lệ', 400);
    throw new AppError('Không upload được ảnh. Vui lòng thử lại.', 502);
  }
}

export async function adminListReviews(req, res) {
  const { page, limit, rating } = parseReviewQuery(req.query, { maxLimit: 100, defaultLimit: 20 });
  const status = ['visible', 'hidden'].includes(req.query.status) ? req.query.status : null;
  const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
  res.json(await reviews.adminListReviews({ page, limit, rating, status, q }));
}

export async function adminReply(req, res) {
  const { review, notify } = await reviews.setReviewReply(req.params.id, req.user._id, req.body);
  // Lần đầu trả lời: email báo khách (không chờ, lỗi email không ảnh hưởng)
  if (notify) sendReviewReplyEmail(notify).catch((err) => reportError(err, 'Gửi email trả lời đánh giá thất bại', { area: 'email' }));
  res.json({ review });
}

export async function adminSetVisibility(req, res) {
  const review = await reviews.setReviewHidden(req.params.id, req.body);
  await refreshStorefront();
  res.json({ review });
}

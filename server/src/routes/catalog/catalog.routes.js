import { Router } from 'express';
import {
  publicGetProduct,
  publicListBrands,
  publicListCategories,
  publicListProducts,
  publicRelatedProducts,
} from '../../controllers/catalog/catalog.controller.js';
import * as r from '../../controllers/catalog/review.controller.js';
import { protect } from '../../middlewares/auth.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { reviewLimiter } from '../../middlewares/rateLimit.middleware.js';
import { requireCloudinary, singleImage } from '../../middlewares/upload.middleware.js';
import { validateReview } from '../../validators/catalog/review.validator.js';

// Phần đọc công khai: chỉ trả sản phẩm đang bán (isActive)
export const categoryRoutes = Router().get('/', publicListCategories);
export const brandRoutes = Router().get('/', publicListBrands);
export const productRoutes = Router()
  .get('/', publicListProducts)
  .get('/:slug', publicGetProduct)
  .get('/:slug/related', publicRelatedProducts)
  // Đánh giá: xem công khai; viết cần đăng nhập và đã nhận hàng
  .get('/:slug/reviews', r.listProductReviews)
  .get('/:slug/reviews/me', protect, r.myReview)
  .post('/:slug/reviews', protect, reviewLimiter, validate(validateReview), r.createReview);

// Đánh giá của chính khách: sửa, xóa, upload ảnh
export const reviewRoutes = Router()
  .use(protect)
  .post('/images', reviewLimiter, requireCloudinary, singleImage('image'), r.uploadReviewImage)
  .put('/:id', reviewLimiter, validate(validateReview), r.updateReview)
  .delete('/:id', r.deleteReview);

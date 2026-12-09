import { Router } from 'express';
import * as c from '../../controllers/catalog/catalog.controller.js';
import { deleteUploadedImage, uploadProductImage } from '../../controllers/catalog/upload.controller.js';
import { cleanupOrphanImagesHandler, previewOrphanImages } from '../../controllers/admin/maintenance.controller.js';
import { adminGetOrder, adminListOrders, adminUpdateOrderStatus } from '../../controllers/admin/adminOrder.controller.js';
import { validateOrderStatus, validateUserLock } from '../../validators/order/shop.validator.js';
import {
  adminGetUserHandler,
  adminListUsersHandler,
  adminLockUserHandler,
  adminStatsHandler,
} from '../../controllers/admin/adminUser.controller.js';
import * as coupon from '../../controllers/admin/adminCoupon.controller.js';
import { adminListReviews, adminReply, adminSetVisibility } from '../../controllers/catalog/review.controller.js';
import { adminRetryRefund } from '../../controllers/order/payment.controller.js';
import { validateCoupon, validateCouponStatus } from '../../validators/order/coupon.validator.js';
import { validateReviewReply, validateReviewVisibility } from '../../validators/catalog/review.validator.js';
import { protect, isAdmin } from '../../middlewares/auth.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { requireCloudinary, singleImage } from '../../middlewares/upload.middleware.js';
import {
  validateBrand,
  validateCategory,
  validateProduct,
  validateOrphanCleanup,
  validateProductStatus,
} from '../../validators/catalog/catalog.validator.js';

const router = Router();

// Mọi route bên dưới: phải đăng nhập VÀ là admin. Đặt một lần ở đầu router
// để không route nào bị quên kiểm tra quyền.
router.use(protect, isAdmin);

router.get('/categories', c.adminListCategories);
router.post('/categories', validate(validateCategory), c.adminCreateCategory);
router.put('/categories/:id', validate(validateCategory), c.adminUpdateCategory);
router.delete('/categories/:id', c.adminDeleteCategory);

router.get('/brands', c.adminListBrands);
router.post('/brands', validate(validateBrand), c.adminCreateBrand);
router.put('/brands/:id', validate(validateBrand), c.adminUpdateBrand);
router.delete('/brands/:id', c.adminDeleteBrand);

router.get('/products', c.adminListProducts);
router.get('/products/:id', c.adminGetProduct);
router.post('/products', validate(validateProduct), c.adminCreateProduct);
router.put('/products/:id', validate(validateProduct), c.adminUpdateProduct);
router.patch('/products/:id/status', validate(validateProductStatus), c.adminSetProductStatus);
router.delete('/products/:id', c.adminDeleteProduct);

router.post('/uploads/images', requireCloudinary, singleImage('image'), uploadProductImage);
router.delete('/uploads/images', requireCloudinary, deleteUploadedImage);

// Số liệu tổng quan (dashboard)
router.get('/stats', adminStatsHandler);

// Người dùng
router.get('/users', adminListUsersHandler);
router.get('/users/:id', adminGetUserHandler);
router.patch('/users/:id/lock', validate(validateUserLock), adminLockUserHandler);

// Đơn hàng
router.get('/orders', adminListOrders);
router.get('/orders/:orderNumber', adminGetOrder);
router.patch('/orders/:orderNumber/status', validate(validateOrderStatus), adminUpdateOrderStatus);
router.post('/orders/:orderNumber/refund', adminRetryRefund);

// Mã giảm giá
router.get('/coupons', coupon.list);
router.post('/coupons', validate(validateCoupon), coupon.create);
router.put('/coupons/:id', validate(validateCoupon), coupon.update);
router.patch('/coupons/:id/status', validate(validateCouponStatus), coupon.setStatus);
router.delete('/coupons/:id', coupon.remove);

// Đánh giá sản phẩm
router.get('/reviews', adminListReviews);
router.patch('/reviews/:id/visibility', validate(validateReviewVisibility), adminSetVisibility);
router.put('/reviews/:id/reply', validate(validateReviewReply), adminReply);

// Dọn ảnh mồ côi trên Cloudinary (nút ở trang /admin)
router.get('/maintenance/orphan-images', requireCloudinary, previewOrphanImages);
router.post(
  '/maintenance/orphan-images/cleanup',
  requireCloudinary,
  validate(validateOrphanCleanup),
  cleanupOrphanImagesHandler
);

export default router;

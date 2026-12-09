import { Router } from 'express';
import * as c from '../../controllers/order/shop.controller.js';
import { protect } from '../../middlewares/auth.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { couponLimiter, orderLimiter } from '../../middlewares/rateLimit.middleware.js';
import { validateAddress, validateProfile } from '../../validators/auth/account.validator.js';
import { validateCouponCheck } from '../../validators/order/coupon.validator.js';
import {
  validateCancel,
  validateCartAdd,
  validateCartItems,
  validateCartPreview,
  validateCartQuantity,
  validateCheckout,
} from '../../validators/order/shop.validator.js';

// Mọi route ở đây cần đăng nhập (protect đặt một lần cho cả router), trừ /cart/preview

export const accountRoutes = Router()
  .use(protect)
  .patch('/profile', validate(validateProfile), c.updateProfile)
  .get('/addresses', c.listAddresses)
  .post('/addresses', validate(validateAddress), c.addAddress)
  .put('/addresses/:id', validate(validateAddress), c.updateAddress)
  .delete('/addresses/:id', c.deleteAddress)
  .patch('/addresses/:id/default', c.setDefaultAddress);

export const cartRoutes = Router()
  // Giỏ của khách chưa đăng nhập nằm ở trình duyệt: server chỉ tính giá / tồn kho, không lưu gì
  .post('/preview', validate(validateCartPreview), c.previewCart)
  .use(protect)
  .post('/merge', validate(validateCartItems), c.mergeCart)
  .get('/', c.getCart)
  .delete('/', c.clearCart)
  .post('/items', validate(validateCartAdd), c.addCartItem)
  .patch('/items/:itemId', validate(validateCartQuantity), c.updateCartItem)
  .delete('/items/:itemId', c.removeCartItem);

export const orderRoutes = Router()
  .use(protect)
  .get('/', c.listOrders)
  .post('/', orderLimiter, validate(validateCheckout), c.placeOrder)
  .get('/:orderNumber', c.getOrder)
  .post('/:orderNumber/cancel', validate(validateCancel), c.cancelOrder)
  .post('/:orderNumber/pay', orderLimiter, c.payOrder);

export const couponRoutes = Router()
  .use(protect)
  .get('/available', c.availableCoupons)
  .post('/check', couponLimiter, validate(validateCouponCheck), c.checkCoupon);

import { Router } from 'express';
import * as c from '../controllers/shop.controller.js';
import { protect } from '../middlewares/auth.middleware.js';
import { validate } from '../middlewares/validate.middleware.js';
import { orderLimiter } from '../middlewares/rateLimit.middleware.js';
import { validateAddress, validateProfile } from '../validators/account.validator.js';
import { validateCancel, validateCartAdd, validateCartQuantity, validateCheckout } from '../validators/shop.validator.js';

// Mọi route ở đây cần đăng nhập (protect đặt một lần cho cả router)

export const accountRoutes = Router()
  .use(protect)
  .patch('/profile', validate(validateProfile), c.updateProfile)
  .get('/addresses', c.listAddresses)
  .post('/addresses', validate(validateAddress), c.addAddress)
  .put('/addresses/:id', validate(validateAddress), c.updateAddress)
  .delete('/addresses/:id', c.deleteAddress)
  .patch('/addresses/:id/default', c.setDefaultAddress);

export const cartRoutes = Router()
  .use(protect)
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
  .post('/:orderNumber/cancel', validate(validateCancel), c.cancelOrder);

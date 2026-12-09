import { Router } from 'express';
import healthRoutes from './health.routes.js';
import authRoutes from './auth/auth.routes.js';
import adminRoutes from './admin/admin.routes.js';
import { brandRoutes, categoryRoutes, productRoutes, reviewRoutes } from './catalog/catalog.routes.js';
import accountRoutes from './auth/account.routes.js';
import { cartRoutes, couponRoutes, orderRoutes } from './order/shop.routes.js';
import paymentRoutes from './order/payment.routes.js';
import chatRoutes from './ai/chat.routes.js';

const router = Router();
router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/categories', categoryRoutes);
router.use('/brands', brandRoutes);
router.use('/products', productRoutes);
router.use('/admin', adminRoutes);
router.use('/account', accountRoutes);
router.use('/cart', cartRoutes);
router.use('/orders', orderRoutes);
router.use('/coupons', couponRoutes);
router.use('/reviews', reviewRoutes);
router.use('/payments', paymentRoutes);
router.use('/chat', chatRoutes);

export default router;

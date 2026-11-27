import { Router } from 'express';
import healthRoutes from './health.routes.js';
import authRoutes from './auth.routes.js';
import adminRoutes from './admin.routes.js';
import { brandRoutes, categoryRoutes, productRoutes } from './catalog.routes.js';
import { accountRoutes, cartRoutes, orderRoutes } from './shop.routes.js';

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

export default router;

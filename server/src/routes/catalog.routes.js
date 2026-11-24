import { Router } from 'express';
import {
  publicGetProduct,
  publicListBrands,
  publicListCategories,
  publicListProducts,
  publicRelatedProducts,
} from '../controllers/catalog.controller.js';

// Phần đọc công khai: chỉ trả sản phẩm đang bán (isActive)
export const categoryRoutes = Router().get('/', publicListCategories);
export const brandRoutes = Router().get('/', publicListBrands);
export const productRoutes = Router()
  .get('/', publicListProducts)
  .get('/:slug', publicGetProduct)
  .get('/:slug/related', publicRelatedProducts);

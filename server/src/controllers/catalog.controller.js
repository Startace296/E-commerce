import * as categories from '../services/category.service.js';
import * as brands from '../services/brand.service.js';
import * as products from '../services/product.service.js';
import { parseListQuery } from '../validators/catalog.validator.js';

// Controller chỉ lo HTTP. Dữ liệu ghi đã được validate() làm sạch (xem routes).

// ---------- Công khai ----------

export async function publicListCategories(req, res) {
  res.json({ categories: await categories.listCategories() });
}

export async function publicListBrands(req, res) {
  res.json({ brands: await brands.listBrands() });
}

export async function publicListProducts(req, res) {
  res.json(await products.listProducts(parseListQuery(req.query, { maxLimit: 48 })));
}

export async function publicGetProduct(req, res) {
  res.json({ product: await products.getProductBySlug(req.params.slug) });
}

export async function publicRelatedProducts(req, res) {
  res.json({ items: await products.getRelatedProducts(req.params.slug) });
}

// ---------- Admin: danh mục ----------

export async function adminListCategories(req, res) {
  res.json({ categories: await categories.listCategories({ withCounts: true }) });
}

export async function adminCreateCategory(req, res) {
  res.status(201).json({ category: await categories.createCategory(req.body) });
}

export async function adminUpdateCategory(req, res) {
  res.json({ category: await categories.updateCategory(req.params.id, req.body) });
}

export async function adminDeleteCategory(req, res) {
  await categories.deleteCategory(req.params.id);
  res.status(204).end();
}

// ---------- Admin: thương hiệu ----------

export async function adminListBrands(req, res) {
  res.json({ brands: await brands.listBrands({ withCounts: true }) });
}

export async function adminCreateBrand(req, res) {
  res.status(201).json({ brand: await brands.createBrand(req.body) });
}

export async function adminUpdateBrand(req, res) {
  res.json({ brand: await brands.updateBrand(req.params.id, req.body) });
}

export async function adminDeleteBrand(req, res) {
  await brands.deleteBrand(req.params.id);
  res.status(204).end();
}

// ---------- Admin: sản phẩm ----------

export async function adminListProducts(req, res) {
  res.json(await products.listProducts(parseListQuery(req.query), { admin: true }));
}

export async function adminGetProduct(req, res) {
  res.json({ product: await products.getProductById(req.params.id) });
}

export async function adminCreateProduct(req, res) {
  res.status(201).json({ product: await products.createProduct(req.body) });
}

export async function adminUpdateProduct(req, res) {
  res.json({ product: await products.updateProduct(req.params.id, req.body) });
}

export async function adminSetProductStatus(req, res) {
  res.json({ product: await products.setProductStatus(req.params.id, req.body.isActive) });
}

export async function adminDeleteProduct(req, res) {
  await products.deleteProduct(req.params.id);
  res.status(204).end();
}

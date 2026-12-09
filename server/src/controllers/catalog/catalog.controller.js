import * as categories from '../../services/catalog/category.service.js';
import * as brands from '../../services/catalog/brand.service.js';
import * as products from '../../services/catalog/product.service.js';
import { parseListQuery } from '../../validators/catalog/catalog.validator.js';
import { TAGS, notifyStorefront } from '../../services/catalog/storefront.service.js';

// Controller chỉ lo HTTP. Dữ liệu ghi đã được validate() làm sạch (xem routes).
// Mỗi thao tác ghi của admin, sau khi lưu DB xong, báo trang khách xóa cache (notifyStorefront
// không bao giờ ném lỗi). Đặt ở controller, không ở service, để script seed (dùng chung service)
// không gọi sang trang khách cho từng sản phẩm.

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
  const category = await categories.createCategory(req.body);
  await notifyStorefront(TAGS.category);
  res.status(201).json({ category });
}

export async function adminUpdateCategory(req, res) {
  const category = await categories.updateCategory(req.params.id, req.body);
  await notifyStorefront(TAGS.category);
  res.json({ category });
}

export async function adminDeleteCategory(req, res) {
  await categories.deleteCategory(req.params.id);
  await notifyStorefront(TAGS.category);
  res.status(204).end();
}

// ---------- Admin: thương hiệu ----------

export async function adminListBrands(req, res) {
  res.json({ brands: await brands.listBrands({ withCounts: true }) });
}

export async function adminCreateBrand(req, res) {
  const brand = await brands.createBrand(req.body);
  await notifyStorefront(TAGS.brand);
  res.status(201).json({ brand });
}

export async function adminUpdateBrand(req, res) {
  const brand = await brands.updateBrand(req.params.id, req.body);
  await notifyStorefront(TAGS.brand);
  res.json({ brand });
}

export async function adminDeleteBrand(req, res) {
  await brands.deleteBrand(req.params.id);
  await notifyStorefront(TAGS.brand);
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
  const product = await products.createProduct(req.body);
  await notifyStorefront(TAGS.product);
  res.status(201).json({ product });
}

export async function adminUpdateProduct(req, res) {
  const product = await products.updateProduct(req.params.id, req.body);
  await notifyStorefront(TAGS.product);
  res.json({ product });
}

export async function adminSetProductStatus(req, res) {
  const product = await products.setProductStatus(req.params.id, req.body.isActive);
  await notifyStorefront(TAGS.product);
  res.json({ product });
}

export async function adminDeleteProduct(req, res) {
  await products.deleteProduct(req.params.id);
  await notifyStorefront(TAGS.product);
  res.status(204).end();
}

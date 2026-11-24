import crypto from 'node:crypto';
import mongoose from 'mongoose';
import Product from '../models/Product.js';
import Category from '../models/Category.js';
import Brand from '../models/Brand.js';
import AppError from '../utils/AppError.js';
import { slugify, escapeRegex } from '../utils/slugify.js';
import { PRODUCT_SORTS } from '../validators/catalog.validator.js';
import { deleteImagesIfUnused, findByIdOr404 } from './catalog.helpers.js';

const NOT_FOUND = 'Không tìm thấy sản phẩm';
const REF_FIELDS = 'name slug';

// ---------- Kiểm tra / chuẩn bị dữ liệu ----------

async function assertRefsExist({ category, brand }) {
  const [hasCategory, hasBrand] = await Promise.all([
    Category.exists({ _id: category }),
    Brand.exists({ _id: brand }),
  ]);
  const errors = {};
  if (!hasCategory) errors.category = 'Danh mục không tồn tại';
  if (!hasBrand) errors.brand = 'Thương hiệu không tồn tại';
  if (Object.keys(errors).length) throw new AppError('Dữ liệu không hợp lệ', 400, errors);
}

// Admin tự nhập slug -> trùng thì báo lỗi. Sinh từ tên -> tự thêm hậu tố -2, -3...
async function resolveSlug({ slug, name }, excludeId) {
  const taken = (s) => Product.exists({ slug: s, ...(excludeId && { _id: { $ne: excludeId } }) });

  if (slug) {
    if (await taken(slug)) {
      throw new AppError('Slug đã được dùng', 409, { slug: 'Slug đã được sản phẩm khác dùng' });
    }
    return slug;
  }

  const base = slugify(name);
  for (let i = 1; i <= 50; i++) {
    const candidate = i === 1 ? base : `${base}-${i}`;
    if (!(await taken(candidate))) return candidate;
  }
  return `${base}-${crypto.randomBytes(3).toString('hex')}`;
}

const autoSku = (slug, variantName) =>
  `${slug}-${slugify(variantName)}`.toUpperCase().slice(0, 58);

// SKU trống -> tự sinh; SKU admin nhập trùng sản phẩm khác -> 409 chỉ rõ biến thể nào
async function resolveSkus(variants, slug, excludeId) {
  const auto = new Set();
  const withSku = variants.map((v, i) => {
    if (v.sku) return v;
    auto.add(i);
    return { ...v, sku: autoSku(slug, v.name) };
  });

  const others = await Product.find(
    { 'variants.sku': { $in: withSku.map((v) => v.sku) }, ...(excludeId && { _id: { $ne: excludeId } }) },
    { 'variants.sku': 1 }
  ).lean();
  const usedElsewhere = new Set(others.flatMap((p) => p.variants.map((v) => v.sku)));

  const errors = {};
  const result = withSku.map((v, i) => {
    if (!usedElsewhere.has(v.sku)) return v;
    if (auto.has(i)) return { ...v, sku: `${v.sku}-${crypto.randomBytes(2).toString('hex').toUpperCase()}` };
    errors[`variants.${i}.sku`] = 'SKU đã được sản phẩm khác dùng';
    return v;
  });
  if (Object.keys(errors).length) throw new AppError('SKU bị trùng', 409, errors);
  return result;
}

// Chỉ giữ _id của biến thể thật sự thuộc sản phẩm này; _id lạ -> coi là biến thể mới.
// Nhờ vậy sửa giá/tồn kho không làm đổi _id (giỏ hàng, đơn hàng sau này trỏ tới _id).
function keepOwnVariantIds(variants, product) {
  const own = new Set((product?.variants || []).map((v) => String(v._id)));
  return variants.map(({ _id, ...v }) => (_id && own.has(_id) ? { _id, ...v } : v));
}

// ---------- Đọc ----------

// Bộ lọc category/brand nhận _id (trang admin) hoặc slug (trang công khai)
async function resolveRef(Model, value) {
  if (!value) return undefined;
  if (mongoose.isValidObjectId(value)) return value;
  const doc = await Model.findOne({ slug: value }, { _id: 1 }).lean();
  return doc?._id ?? null; // null = slug không tồn tại -> kết quả rỗng
}

export async function listProducts(params, { admin = false } = {}) {
  const { page, limit, q, sort, status } = params;
  const filter = {};

  if (!admin) filter.isActive = true;
  else if (status !== 'all') filter.isActive = status === 'active';

  const [category, brand] = await Promise.all([
    resolveRef(Category, params.category),
    resolveRef(Brand, params.brand),
  ]);
  if (category === null || brand === null) {
    return { items: [], page, limit, total: 0, totalPages: 0 };
  }
  if (category) filter.category = category;
  if (brand) filter.brand = brand;

  if (q) {
    const term = slugify(q).replace(/-/g, ' ');
    if (term) filter.searchName = { $regex: escapeRegex(term) };
  }

  const [items, total] = await Promise.all([
    Product.find(filter)
      .sort(PRODUCT_SORTS[sort])
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('category', REF_FIELDS)
      .populate('brand', REF_FIELDS),
    Product.countDocuments(filter),
  ]);

  return { items, page, limit, total, totalPages: Math.ceil(total / limit) };
}

// Admin: lấy theo id, category/brand để nguyên id (form chọn theo id)
export async function getProductById(id) {
  return findByIdOr404(Product, id, NOT_FOUND);
}

// Công khai: chỉ sản phẩm đang bán
export async function getProductBySlug(slug) {
  const product = await Product.findOne({ slug, isActive: true })
    .populate('category', REF_FIELDS)
    .populate('brand', REF_FIELDS);
  if (!product) throw new AppError(NOT_FOUND, 404);
  return product;
}

// ---------- Ghi ----------

export async function createProduct(data) {
  await assertRefsExist(data);
  const slug = await resolveSlug(data);
  const variants = await resolveSkus(keepOwnVariantIds(data.variants, null), slug);
  return Product.create({ ...data, slug, variants });
}

export async function updateProduct(id, data) {
  const product = await findByIdOr404(Product, id, NOT_FOUND);
  await assertRefsExist(data);

  // Sửa mà không nhập slug -> giữ slug cũ (không làm hỏng link đã chia sẻ)
  const slug = await resolveSlug({ ...data, slug: data.slug || product.slug }, product._id);
  const variants = await resolveSkus(keepOwnVariantIds(data.variants, product), slug, product._id);

  const oldImageIds = product.images.map((img) => img.publicId);
  product.set({ ...data, slug, variants });
  await product.save();

  const kept = new Set(product.images.map((img) => img.publicId));
  await deleteImagesIfUnused(oldImageIds.filter((pid) => pid && !kept.has(pid)));
  return product;
}

export async function setProductStatus(id, isActive) {
  const product = await findByIdOr404(Product, id, NOT_FOUND);
  product.isActive = isActive;
  return product.save();
}

export async function deleteProduct(id) {
  const product = await findByIdOr404(Product, id, NOT_FOUND);
  await product.deleteOne();
  await deleteImagesIfUnused(product.images.map((img) => img.publicId));
}

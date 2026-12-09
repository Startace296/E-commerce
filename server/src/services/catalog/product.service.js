import crypto from 'node:crypto';
import mongoose from 'mongoose';
import Product from '../../models/catalog/Product.js';
import Category from '../../models/catalog/Category.js';
import Brand from '../../models/catalog/Brand.js';
import AppError from '../../utils/AppError.js';
import { slugify, escapeRegex } from '../../utils/slugify.js';
import { PRODUCT_SORTS } from '../../validators/catalog/catalog.validator.js';
import { deleteImagesIfUnused, findByIdOr404 } from './catalog.helpers.js';

const NOT_FOUND = 'Không tìm thấy sản phẩm';
const REF_FIELDS = 'name slug';
// Danh sách công khai không cần văn bản dài (mô tả, thành phần, cách dùng): giảm kích thước trả về
const PUBLIC_LIST_EXCLUDE = '-description -ingredients -usage';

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

// Bộ lọc category/brand nhận danh sách _id (trang admin) hoặc slug (trang công khai).
// undefined = không lọc; [] = có lọc nhưng không giá trị nào tồn tại -> kết quả rỗng.
async function resolveRefs(Model, values = []) {
  if (!values.length) return undefined;
  const ids = values.filter((v) => mongoose.isValidObjectId(v));
  const slugs = values.filter((v) => !mongoose.isValidObjectId(v));
  const found = slugs.length ? await Model.find({ slug: { $in: slugs } }, { _id: 1 }).lean() : [];
  return [...ids, ...found.map((d) => d._id)];
}

export async function listProducts(params, { admin = false } = {}) {
  const { page, limit, q, sort, status, skin = [], minPrice = null, maxPrice = null } = params;
  const filter = {};
  const empty = { items: [], page, limit, total: 0, totalPages: 0 };

  if (!admin) filter.isActive = true;
  else if (status !== 'all') filter.isActive = status === 'active';

  const [category, brand] = await Promise.all([
    resolveRefs(Category, params.category),
    resolveRefs(Brand, params.brand),
  ]);
  if (category?.length === 0 || brand?.length === 0) return empty;
  if (category) filter.category = { $in: category };
  if (brand) filter.brand = { $in: brand };
  if (skin.length) filter.skinTypes = { $in: skin };

  // Khoảng giá: sản phẩm có khoảng giá [minPrice, maxPrice] giao với khoảng lọc,
  // tức có ít nhất một mức giá rơi vào khoảng (tính trên giá thấp nhất / cao nhất của các biến thể)
  if (minPrice !== null) filter.maxPrice = { $gte: minPrice };
  if (maxPrice !== null) filter.minPrice = { $lte: maxPrice };

  if (q) {
    const term = slugify(q).replace(/-/g, ' ');
    if (term) filter.searchName = { $regex: escapeRegex(term) };
  }

  const [items, total] = await Promise.all([
    Product.find(filter, admin ? undefined : PUBLIC_LIST_EXCLUDE)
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

// Sản phẩm liên quan, theo thứ tự ưu tiên:
// 1. Cùng danh mục: trùng nhiều loại da hơn đứng trước, cùng mức thì bán chạy hơn đứng trước
// 2. Chưa đủ: cùng thương hiệu (danh mục khác)
// 3. Vẫn chưa đủ: cùng loại da ở danh mục khác (vd. tẩy trang da nhạy cảm -> serum da nhạy cảm)
export const RELATED_LIMIT = 8;
const RELATED_POOL = 60;

export async function getRelatedProducts(slug, limit = RELATED_LIMIT) {
  const product = await Product.findOne({ slug, isActive: true }, { category: 1, brand: 1, skinTypes: 1 }).lean();
  if (!product) throw new AppError(NOT_FOUND, 404);

  const base = { isActive: true, _id: { $ne: product._id } };
  const sameCategory = await Product.find({ ...base, category: product.category }, PUBLIC_LIST_EXCLUDE)
    .sort(PRODUCT_SORTS['best-selling'])
    .limit(RELATED_POOL)
    .populate('category', REF_FIELDS)
    .populate('brand', REF_FIELDS);

  const skins = new Set(product.skinTypes);
  const overlap = (p) => p.skinTypes.filter((k) => skins.has(k)).length;
  // sort ổn định: cùng số loại da trùng thì giữ thứ tự bán chạy
  const ranked = sameCategory.sort((a, b) => overlap(b) - overlap(a)).slice(0, limit);
  if (ranked.length >= limit) return ranked;

  const result = [...ranked];
  const fill = async (extraFilter) => {
    if (result.length >= limit) return;
    const more = await Product.find(
      { ...base, ...extraFilter, _id: { $nin: [product._id, ...result.map((p) => p._id)] } },
      PUBLIC_LIST_EXCLUDE
    )
      .sort(PRODUCT_SORTS['best-selling'])
      .limit(limit - result.length)
      .populate('category', REF_FIELDS)
      .populate('brand', REF_FIELDS);
    result.push(...more);
  };

  await fill({ brand: product.brand });
  if (product.skinTypes.length) await fill({ skinTypes: { $in: product.skinTypes } });
  return result;
}

// ---------- Ghi ----------

export async function createProduct(data) {
  await assertRefsExist(data);
  const slug = await resolveSlug(data);
  const variants = await resolveSkus(keepOwnVariantIds(data.variants, null), slug);
  return Product.create({ ...data, slug, variants });
}

export async function updateProduct(id, { expectedUpdatedAt, ...data }) {
  const product = await findByIdOr404(Product, id, NOT_FOUND);
  // Sản phẩm đã đổi kể từ lúc admin mở form (đơn hàng trừ kho, admin khác vừa sửa...) -> không
  // cho lưu đè, nếu không tồn kho trong form (số cũ) sẽ ghi đè số đã bị trừ.
  if (expectedUpdatedAt && product.updatedAt.getTime() !== expectedUpdatedAt.getTime()) {
    throw new AppError(
      'Sản phẩm vừa được thay đổi (có thể do khách đặt hàng làm đổi tồn kho). Vui lòng tải lại trang để lấy số mới nhất rồi sửa lại.',
      409
    );
  }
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

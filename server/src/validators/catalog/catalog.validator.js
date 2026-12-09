import mongoose from 'mongoose';
import { slugify } from '../../utils/slugify.js';
import { isOwnPublicId } from '../../services/media/cloudinary.service.js';
import { MAX_IMAGES, MAX_TEXT, MAX_VARIANTS, SKIN_TYPES } from '../../models/catalog/Product.js';

// Validator thuần: nhận body thô, trả { errors, data }. Chỉ giữ các field cho phép
// (client không tự đặt được slug sai, minPrice, totalStock...). Lỗi theo field dạng
// "variants.0.price" để form hiện đúng chỗ.

const MAX_PRICE = 1_000_000_000;
const MAX_STOCK = 1_000_000;

const str = (v) => (typeof v === 'string' ? v.trim() : '');

// Nhận số hoặc chuỗi số (input của form); trả NaN nếu không hợp lệ, null nếu bỏ trống
function num(v) {
  if (v === undefined || v === null || v === '') return null;
  if (typeof v === 'number') return v;
  if (typeof v === 'string' && /^\s*\d+(\.\d+)?\s*$/.test(v)) return Number(v);
  return NaN;
}

function checkIntRange(value, { min = 0, max, label }) {
  if (value === null) return `Vui lòng nhập ${label}`;
  if (!Number.isFinite(value) || !Number.isInteger(value)) return `${label[0].toUpperCase()}${label.slice(1)} phải là số nguyên`;
  if (value < min) return `${label[0].toUpperCase()}${label.slice(1)} không được âm`;
  if (value > max) return `${label[0].toUpperCase()}${label.slice(1)} quá lớn`;
  return null;
}

// Ảnh: url https; publicId (nếu có) phải thuộc thư mục của shop trên Cloudinary
function cleanImage(raw) {
  if (!raw || typeof raw !== 'object') return { error: 'Ảnh không hợp lệ' };
  const url = str(raw.url);
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return { error: 'URL ảnh không hợp lệ' };
  }
  if (parsed.protocol !== 'https:') return { error: 'URL ảnh phải dùng https' };
  const publicId = raw.publicId == null || raw.publicId === '' ? null : raw.publicId;
  if (publicId !== null && !isOwnPublicId(publicId)) return { error: 'Ảnh không thuộc kho ảnh của shop' };
  return { image: { url, publicId } };
}

function checkNameDescription(body, errors, { label, maxName = 60 }) {
  const name = str(body.name);
  const description = str(body.description);
  if (!name) errors.name = `Vui lòng nhập tên ${label}`;
  else if (name.length > maxName) errors.name = `Tên ${label} tối đa ${maxName} ký tự`;
  else if (!slugify(name)) errors.name = `Tên ${label} phải có chữ hoặc số`;
  if (description.length > 500) errors.description = 'Mô tả tối đa 500 ký tự';
  return { name, description };
}

export function validateCategory(body = {}) {
  const errors = {};
  const data = checkNameDescription(body, errors, { label: 'danh mục' });
  return { errors, data };
}

export function validateBrand(body = {}) {
  const errors = {};
  const data = checkNameDescription(body, errors, { label: 'thương hiệu' });
  let logo = null;
  if (body.logo) {
    const r = cleanImage(body.logo);
    if (r.error) errors.logo = r.error;
    else logo = r.image;
  }
  return { errors, data: { ...data, logo } };
}

function cleanVariant(raw, i, errors) {
  const v = raw && typeof raw === 'object' ? raw : {};
  const key = (f) => `variants.${i}.${f}`;
  const out = {};

  if (v._id !== undefined && v._id !== null && v._id !== '') {
    if (!mongoose.isValidObjectId(v._id)) errors[key('_id')] = 'Mã biến thể không hợp lệ';
    else out._id = String(v._id);
  }

  out.name = str(v.name);
  if (!out.name) errors[key('name')] = 'Vui lòng nhập tên biến thể (vd. 50ml)';
  else if (out.name.length > 50) errors[key('name')] = 'Tên biến thể tối đa 50 ký tự';

  // SKU để trống -> service tự sinh từ slug sản phẩm + tên biến thể
  out.sku = str(v.sku).toUpperCase();
  if (out.sku && !/^[A-Z0-9._-]{1,64}$/.test(out.sku)) {
    errors[key('sku')] = 'SKU chỉ gồm chữ, số, dấu . _ - (tối đa 64 ký tự)';
  }

  out.price = num(v.price);
  const priceErr = checkIntRange(out.price, { max: MAX_PRICE, label: 'giá' });
  if (priceErr) errors[key('price')] = priceErr;

  out.compareAtPrice = num(v.compareAtPrice);
  if (out.compareAtPrice !== null) {
    const err = checkIntRange(out.compareAtPrice, { max: MAX_PRICE, label: 'giá gốc' });
    if (err) errors[key('compareAtPrice')] = err;
    else if (!priceErr && out.compareAtPrice <= out.price) {
      errors[key('compareAtPrice')] = 'Giá gốc phải lớn hơn giá bán';
    }
  }

  out.stock = num(v.stock) ?? 0;
  const stockErr = checkIntRange(out.stock, { max: MAX_STOCK, label: 'tồn kho' });
  if (stockErr) errors[key('stock')] = stockErr;

  return out;
}

export function validateProduct(body = {}) {
  const errors = {};

  const name = str(body.name);
  if (!name) errors.name = 'Vui lòng nhập tên sản phẩm';
  else if (name.length > 200) errors.name = 'Tên sản phẩm tối đa 200 ký tự';

  // slug tùy chọn: bỏ trống thì sinh từ tên (khi tạo) hoặc giữ nguyên (khi sửa)
  const slug = slugify(str(body.slug));
  if (str(body.slug) && !slug) errors.slug = 'Slug không hợp lệ';
  if (!errors.name && !slug && !slugify(name)) errors.name = 'Tên sản phẩm phải có chữ hoặc số';

  const description = str(body.description);
  if (description.length > MAX_TEXT) errors.description = `Mô tả tối đa ${MAX_TEXT} ký tự`;
  const ingredients = str(body.ingredients);
  if (ingredients.length > MAX_TEXT) errors.ingredients = `Thành phần tối đa ${MAX_TEXT} ký tự`;
  const usage = str(body.usage);
  if (usage.length > MAX_TEXT) errors.usage = `Cách dùng tối đa ${MAX_TEXT} ký tự`;

  // Loại da: mảng key trong SKIN_TYPES, bỏ trùng. Thiếu field = [] (sản phẩm không dành riêng cho da)
  let skinTypes = [];
  if (body.skinTypes !== undefined && !Array.isArray(body.skinTypes)) {
    errors.skinTypes = 'Loại da không hợp lệ';
  } else if ((body.skinTypes || []).some((k) => !Object.hasOwn(SKIN_TYPES, k))) {
    errors.skinTypes = 'Loại da không hợp lệ';
  } else {
    skinTypes = [...new Set(body.skinTypes || [])];
  }

  const category = str(body.category);
  if (!category) errors.category = 'Vui lòng chọn danh mục';
  else if (!mongoose.isValidObjectId(category)) errors.category = 'Danh mục không hợp lệ';

  const brand = str(body.brand);
  if (!brand) errors.brand = 'Vui lòng chọn thương hiệu';
  else if (!mongoose.isValidObjectId(brand)) errors.brand = 'Thương hiệu không hợp lệ';

  const images = [];
  if (body.images !== undefined && !Array.isArray(body.images)) errors.images = 'Danh sách ảnh không hợp lệ';
  else {
    const raw = body.images || [];
    if (raw.length > MAX_IMAGES) errors.images = `Tối đa ${MAX_IMAGES} ảnh`;
    raw.slice(0, MAX_IMAGES).forEach((img, i) => {
      const r = cleanImage(img);
      if (r.error) errors[`images.${i}`] = r.error;
      else images.push(r.image);
    });
    if (new Set(images.map((img) => img.url)).size !== images.length) errors.images = 'Ảnh bị trùng';
  }

  let variants = [];
  if (!Array.isArray(body.variants) || body.variants.length === 0) {
    errors.variants = 'Cần ít nhất 1 biến thể';
  } else if (body.variants.length > MAX_VARIANTS) {
    errors.variants = `Tối đa ${MAX_VARIANTS} biến thể`;
  } else {
    variants = body.variants.map((v, i) => cleanVariant(v, i, errors));
    const names = new Set();
    const skus = new Set();
    variants.forEach((v, i) => {
      const n = v.name.toLowerCase();
      if (n && names.has(n)) errors[`variants.${i}.name`] = 'Tên biến thể bị trùng';
      if (v.sku && skus.has(v.sku)) errors[`variants.${i}.sku`] = 'SKU bị trùng';
      names.add(n);
      if (v.sku) skus.add(v.sku);
    });
  }

  const isActive = body.isActive === undefined ? true : body.isActive === true;
  if (body.isActive !== undefined && typeof body.isActive !== 'boolean') {
    errors.isActive = 'Trạng thái không hợp lệ';
  }

  // Khi sửa: thời điểm sản phẩm được tải vào form (updatedAt). Server từ chối nếu sản phẩm đã đổi
  // từ lúc đó (vd. khách đặt hàng làm giảm tồn kho), tránh form ghi đè tồn kho cũ lên số mới.
  let expectedUpdatedAt;
  if (body.updatedAt !== undefined) {
    const t = typeof body.updatedAt === 'string' ? new Date(body.updatedAt) : null;
    if (!t || Number.isNaN(t.getTime())) errors.updatedAt = 'Thời điểm cập nhật không hợp lệ';
    else expectedUpdatedAt = t;
  }

  return {
    errors,
    data: {
      name, slug, description, ingredients, usage, skinTypes, category, brand, images, variants, isActive,
      ...(expectedUpdatedAt && { expectedUpdatedAt }),
    },
  };
}

export function validateProductStatus(body = {}) {
  const errors = {};
  if (typeof body.isActive !== 'boolean') errors.isActive = 'Trạng thái không hợp lệ';
  return { errors, data: { isActive: body.isActive } };
}

// Query danh sách: luôn trả giá trị an toàn (không lỗi), giá trị lạ -> mặc định
export const PRODUCT_SORTS = {
  newest: { createdAt: -1, _id: -1 },
  oldest: { createdAt: 1, _id: 1 },
  'price-asc': { minPrice: 1, _id: 1 },
  'price-desc': { minPrice: -1, _id: -1 },
  'name-asc': { name: 1, _id: 1 },
  'best-selling': { soldCount: -1, _id: -1 },
  'top-rated': { ratingAvg: -1, ratingCount: -1, _id: -1 },
};

const MAX_FILTER_VALUES = 20;
const MAX_PRICE_FILTER = 1_000_000_000;

// "cocoon,klairs" hoặc ?brand=cocoon&brand=klairs (Express đọc thành mảng) -> ['cocoon', 'klairs']
function parseList(value) {
  const raw = Array.isArray(value) ? value : [value];
  const items = raw
    .filter((v) => typeof v === 'string')
    .flatMap((v) => v.split(','))
    .map((v) => v.trim().toLowerCase())
    .filter(Boolean);
  return [...new Set(items)].slice(0, MAX_FILTER_VALUES);
}

// Giá lọc: số nguyên >= 0, sai định dạng -> bỏ qua (không lỗi)
function parsePrice(value) {
  if (typeof value !== 'string' || !/^\d{1,10}$/.test(value.trim())) return null;
  const n = Number(value);
  return n <= MAX_PRICE_FILTER ? n : null;
}

export function parseListQuery(query = {}, { maxLimit = 100, defaultLimit = 20 } = {}) {
  const intOr = (v, def) => {
    const n = Number.parseInt(v, 10);
    return Number.isFinite(n) && n > 0 ? n : def;
  };
  const page = Math.min(intOr(query.page, 1), 10_000);
  const limit = Math.min(intOr(query.limit, defaultLimit), maxLimit);
  const q = typeof query.q === 'string' ? query.q.trim().slice(0, 100) : '';
  const sort = Object.hasOwn(PRODUCT_SORTS, query.sort) ? query.sort : 'newest';
  let minPrice = parsePrice(query.minPrice);
  let maxPrice = parsePrice(query.maxPrice);
  // Nhập ngược (từ 500k đến 100k) -> đảo lại thay vì trả rỗng
  if (minPrice !== null && maxPrice !== null && minPrice > maxPrice) [minPrice, maxPrice] = [maxPrice, minPrice];
  return {
    page,
    limit,
    q,
    sort,
    // Nhiều giá trị = HOẶC: ?brand=cocoon,klairs -> sản phẩm của Cocoon hoặc Klairs
    category: parseList(query.category),
    brand: parseList(query.brand),
    skin: parseList(query.skin).filter((k) => Object.hasOwn(SKIN_TYPES, k)),
    minPrice,
    maxPrice,
    status: ['active', 'inactive'].includes(query.status) ? query.status : 'all',
  };
}

// POST /api/admin/maintenance/orphan-images/cleanup { publicIds: string[], force?: boolean }
// Bắt buộc gửi danh sách: admin chỉ xóa đúng những ảnh đã xem trước.
export const MAX_CLEANUP_IDS = 1000;

export function validateOrphanCleanup(body = {}) {
  const errors = {};
  const { publicIds, force } = body;
  let ids = [];
  if (!Array.isArray(publicIds) || !publicIds.length) {
    errors.publicIds = 'Chưa chọn ảnh nào để xóa';
  } else if (publicIds.length > MAX_CLEANUP_IDS) {
    errors.publicIds = `Tối đa ${MAX_CLEANUP_IDS} ảnh mỗi lần`;
  } else if (!publicIds.every(isOwnPublicId)) {
    errors.publicIds = 'Có ảnh không thuộc thư mục của shop';
  } else {
    ids = [...new Set(publicIds)];
  }
  if (force !== undefined && typeof force !== 'boolean') errors.force = 'force phải là true/false';
  return { errors, data: { publicIds: ids, force: force === true } };
}

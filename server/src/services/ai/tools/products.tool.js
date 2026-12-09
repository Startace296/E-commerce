import Product, { SKIN_TYPES } from '../../../models/catalog/Product.js';
import Category from '../../../models/catalog/Category.js';
import Brand from '../../../models/catalog/Brand.js';
import AppError from '../../../utils/AppError.js';
import { escapeRegex, slugify } from '../../../utils/slugify.js';
import { PRODUCT_SORTS } from '../../../validators/catalog/catalog.validator.js';
import { normalize, parseSearchArgs } from './productQuery.js';

// Tool cho trợ lý AI đọc sản phẩm thật trong DB. Chỉ đọc, chỉ sản phẩm đang bán.
// Dữ liệu trả về rút gọn: model chạy trên máy chỉ đọc được khoảng 8000 token mỗi lần.

export const SEARCH_LIMIT = 5;
export const SEARCH_MAX_LIMIT = 8;
const POOL = 100; // số sản phẩm lấy ra để xếp hạng theo từ khóa
const MAX_VARIANTS = 4;
const TEXT_LIMITS = { description: 500, ingredients: 500, usage: 400 };
const REF = 'name slug';
const AI_SORTS = ['best-selling', 'price-asc', 'price-desc', 'top-rated', 'newest'];

// Mô tả tool ngắn, bằng tiếng Việt: model nhỏ đọc dễ hơn

export const searchProductsTool = {
  name: 'search_products',
  description:
    'Tìm sản phẩm đang bán trong cửa hàng. Dùng khi khách hỏi nên mua / dùng sản phẩm gì. ' +
    'Chỉ giới thiệu sản phẩm có trong kết quả.',
  parameters: {
    type: 'object',
    properties: {
      query: { type: 'string', description: 'Từ khóa, vd: sữa rửa mặt, serum giảm mụn, dầu gội, nước hoa' },
      skinType: {
        type: 'string',
        enum: Object.keys(SKIN_TYPES),
        description:
          'Loại da mặt: dau (dầu), kho (khô), hon-hop (hỗn hợp), nhay-cam (nhạy cảm), thuong (thường). ' +
          'Bỏ trống với tóc, nước hoa',
      },
      category: { type: 'string', description: 'Danh mục, vd: Toner, Serum, Nước hoa, Chăm sóc tóc' },
      brand: { type: 'string', description: 'Thương hiệu, vd: Cocoon, CeraVe' },
      minPrice: { type: 'number', description: 'Giá thấp nhất (VND)' },
      maxPrice: { type: 'number', description: 'Giá cao nhất (VND), vd: 400000' },
      sort: { type: 'string', enum: AI_SORTS, description: 'Mặc định best-selling (bán chạy)' },
    },
    required: [],
  },
};

export const getProductTool = {
  name: 'get_product',
  description:
    'Xem chi tiết 1 sản phẩm: mô tả, thành phần, cách dùng, các dung tích và giá. ' +
    'Dùng khi khách hỏi kỹ về 1 sản phẩm đã có trong kết quả tìm kiếm.',
  parameters: {
    type: 'object',
    properties: {
      slug: { type: 'string', description: 'slug của sản phẩm (lấy từ kết quả search_products)' },
    },
    required: ['slug'],
  },
};

const truncate = (text = '', max) => (text.length > max ? `${text.slice(0, max).trimEnd()}…` : text);
const skinLabels = (keys = []) => keys.map((k) => SKIN_TYPES[k]).filter(Boolean);
const urlOf = (slug) => `/products/${slug}`;

function ratingOf(p) {
  return p.ratingCount > 0 ? { avg: p.ratingAvg, count: p.ratingCount } : undefined;
}

// Dạng gọn cho danh sách: đủ để model tư vấn và để giao diện vẽ thẻ sản phẩm
export function toSummary(p, { maxPrice = null } = {}) {
  const inStock = p.variants.filter((v) => v.stock > 0);
  // Có giới hạn giá: ưu tiên kể các dung tích vừa túi tiền trước
  const variants = [...inStock]
    .sort((a, b) => (maxPrice === null ? 0 : (a.price <= maxPrice ? 0 : 1) - (b.price <= maxPrice ? 0 : 1)))
    .slice(0, MAX_VARIANTS)
    .map((v) => ({ name: v.name, price: v.price }));
  return {
    slug: p.slug,
    name: p.name,
    brand: p.brand?.name,
    category: p.category?.name,
    priceFrom: p.minPrice,
    priceTo: p.maxPrice !== p.minPrice ? p.maxPrice : undefined,
    skinTypes: skinLabels(p.skinTypes),
    variants,
    rating: ratingOf(p),
    image: p.images?.[0]?.url,
    url: urlOf(p.slug),
  };
}

export function toDetail(p) {
  return {
    slug: p.slug,
    name: p.name,
    brand: p.brand?.name,
    category: p.category?.name,
    skinTypes: skinLabels(p.skinTypes),
    description: truncate(p.description, TEXT_LIMITS.description),
    ingredients: truncate(p.ingredients, TEXT_LIMITS.ingredients),
    usage: truncate(p.usage, TEXT_LIMITS.usage),
    variants: p.variants.map((v) => ({
      name: v.name,
      price: v.price,
      compareAtPrice: v.compareAtPrice ?? undefined,
      inStock: v.stock > 0,
    })),
    rating: ratingOf(p),
    image: p.images?.[0]?.url,
    url: urlOf(p.slug),
  };
}

function baseFilter({ skinType, category, brand, minPrice, maxPrice }) {
  const filter = { isActive: true, totalStock: { $gt: 0 } };
  if (skinType) filter.skinTypes = skinType;
  if (category) filter.category = category._id;
  if (brand) filter.brand = brand._id;
  // Giống trang danh sách: có ít nhất 1 dung tích rơi vào khoảng giá
  if (minPrice !== null) filter.maxPrice = { $gte: minPrice };
  if (maxPrice !== null) filter.minPrice = { $lte: maxPrice };
  return filter;
}

// Khớp đầu từ: "niacin" khớp "niacinamide", nhưng "con" không khớp giữa "bacon"
const termRegex = (t) => new RegExp(`\\b${escapeRegex(t)}`);
// Khớp nguyên từ: "co" không khớp "con"
const wordRegex = (t) => new RegExp(`\\b${escapeRegex(t)}\\b`);
const keywordFilter = (terms) => ({ searchName: { $in: terms.map(termRegex) } });

function findProducts(filter, sort, limit) {
  return Product.find(filter, '+searchName -description -ingredients -usage')
    .sort(PRODUCT_SORTS[sort])
    .limit(limit)
    .populate('category', REF)
    .populate('brand', REF)
    .lean();
}

// Thử bỏ từng bộ lọc để gợi ý cho khách ("bỏ giới hạn giá thì có 3 sản phẩm").
// withTerms: chỉ đếm sản phẩm khớp từ khóa (có sản phẩm cùng bộ lọc nhưng không khớp từ khóa,
// vd. shop có serum giảm mụn nhưng giá cao hơn ngân sách của khách).
async function hintsFor(parsed, { withTerms = false } = {}) {
  const hints = [];
  const what = withTerms ? 'sản phẩm khớp từ khóa' : 'sản phẩm';
  const checks = [
    ['minPrice', 'maxPrice', 'giới hạn giá'],
    ['skinType', null, 'loại da'],
    ['brand', null, 'thương hiệu'],
  ];
  for (const [a, b, label] of checks) {
    if (parsed[a] === null && (b === null || parsed[b] === null)) continue;
    const relaxed = { ...parsed, [a]: null, ...(b ? { [b]: null } : {}) };
    const filter = { ...baseFilter(relaxed), ...(withTerms ? keywordFilter(parsed.terms) : {}) };
    const count = await Product.countDocuments(filter);
    if (count) hints.push(`Bỏ ${label} thì có ${count} ${what}`);
  }
  return hints;
}

const hasSkinTypes = (category) =>
  Product.exists({ category: category._id, isActive: true, 'skinTypes.0': { $exists: true } });

async function loadRefs() {
  const [categories, brands] = await Promise.all([Category.find({}, REF).lean(), Brand.find({}, REF).lean()]);
  return { categories, brands };
}

// Câu có nhắc danh mục / thương hiệu cửa hàng có ("có dầu gội bưởi không?") -> đang hỏi sản phẩm
export async function mentionsCatalog(text) {
  if (typeof text !== 'string' || !text.trim()) return false;
  const parsed = parseSearchArgs({ query: text }, await loadRefs());
  return Boolean(parsed.category || parsed.brand);
}

export async function searchProducts(args = {}) {
  const parsed = parseSearchArgs(args, await loadRefs());
  // Danh mục không chia theo loại da (tóc, nước hoa): bỏ lọc loại da. Model hay tự điền
  // skinType "dầu" khi thấy "dầu gội", còn "da đầu" bỏ dấu thì trùng "da dầu"
  if (parsed.skinType && parsed.category && !(await hasSkinTypes(parsed.category))) parsed.skinType = null;
  const sort = AI_SORTS.includes(args.sort) ? args.sort : 'best-selling';
  const limit = Math.min(Math.max(Number(args.limit) || SEARCH_LIMIT, 1), SEARCH_MAX_LIMIT);
  const filter = baseFilter(parsed);

  let products = [];
  let matchedKeywords;
  if (parsed.terms.length) {
    // Lấy các sản phẩm có ít nhất 1 từ khóa trong tên, xếp theo số từ khóa khớp
    // (cùng số thì giữ thứ tự sắp xếp đã chọn, mặc định bán chạy trước)
    const pool = await findProducts({ ...filter, ...keywordFilter(parsed.terms) }, sort, POOL);
    const score = (p) => parsed.terms.filter((t) => termRegex(t).test(p.searchName)).length;
    products = pool
      .map((p, i) => ({ p, i, s: score(p) }))
      .sort((a, b) => b.s - a.s || a.i - b.i)
      .slice(0, limit)
      .map((x) => x.p);
    matchedKeywords = products.length > 0;
  }
  // Không có từ khóa, hoặc không sản phẩm nào khớp từ khóa: gợi ý theo bộ lọc
  if (!products.length) products = await findProducts(filter, sort, limit);

  const result = {
    appliedFilters: {
      skinType: parsed.skinType ? SKIN_TYPES[parsed.skinType] : undefined,
      category: parsed.category?.name,
      brand: parsed.brand?.name,
      minPrice: parsed.minPrice ?? undefined,
      maxPrice: parsed.maxPrice ?? undefined,
      keywords: parsed.terms.length ? parsed.terms : undefined,
    },
    products: products.map((p) => toSummary(p, parsed)),
  };
  let hints = [];
  if (matchedKeywords === false && products.length) {
    result.note = 'Không có sản phẩm khớp từ khóa, đây là sản phẩm cùng bộ lọc. Hãy nói rõ với khách.';
    hints = await hintsFor(parsed, { withTerms: true });
  }
  if (!products.length) {
    result.note = 'Không có sản phẩm phù hợp. Không được tự bịa sản phẩm.';
    hints = await hintsFor(parsed);
  }
  if (hints.length) result.hints = hints;
  if (parsed.notes.length) result.warnings = parsed.notes;
  return result;
}

export async function getProduct(args = {}) {
  const input = [args.slug, args.name, args.product].find((v) => typeof v === 'string' && v.trim());
  if (!input) throw new AppError('Thiếu slug sản phẩm', 400);

  const query = (filter) =>
    Product.findOne({ ...filter, isActive: true })
      .sort({ soldCount: -1 })
      .populate('category', REF)
      .populate('brand', REF)
      .lean();

  // Model có thể gửi slug, hoặc tên sản phẩm, hoặc tự đoán slug gần đúng ("cicaplast-baume-b5plus")
  const product = (await query({ slug: slugify(input) })) || (await findByWords(input));
  if (!product) {
    throw new AppError(`Không tìm thấy sản phẩm "${input}" đang bán. Hãy gọi search_products để lấy đúng slug.`, 404);
  }
  return toDetail(product);
}

// Tìm theo nguyên từ: chọn sản phẩm khớp nhiều từ nhất nếu khớp ít nhất 2/3 số từ và
// không có sản phẩm khác khớp bằng (mơ hồ thì không đoán: "toner xyz" khớp mọi toner).
export const MIN_WORD_MATCH = 2 / 3;
async function findByWords(input) {
  const words = [...new Set(normalize(input).split(' ').filter((w) => w.length > 1))].slice(0, 8);
  if (!words.length) return null;
  const candidates = await Product.find(
    { isActive: true, searchName: { $in: words.map(wordRegex) } },
    '+searchName'
  )
    .limit(POOL)
    .populate('category', REF)
    .populate('brand', REF)
    .lean();
  const scored = candidates
    .map((p) => ({ p, score: words.filter((w) => wordRegex(w).test(p.searchName)).length / words.length }))
    .sort((a, b) => b.score - a.score);
  const [best, second] = scored;
  if (!best || best.score < MIN_WORD_MATCH || (second && second.score === best.score)) return null;
  return best.p;
}

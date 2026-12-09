import Category from '../src/models/catalog/Category.js';
import Brand from '../src/models/catalog/Brand.js';
import Product from '../src/models/catalog/Product.js';
import { slugify } from '../src/utils/slugify.js';
import { validateBrand, validateCategory, validateProduct } from '../src/validators/catalog/catalog.validator.js';
import { createProduct, updateProduct } from '../src/services/catalog/product.service.js';
import * as seed from './seed-data.js';

// Đi qua đúng validator + service mà API dùng: dữ liệu seed phải hợp lệ như dữ liệu admin nhập.
function mustBeValid(validator, body, label) {
  const { errors, data } = validator(body);
  if (Object.keys(errors).length) {
    throw new Error(`Dữ liệu seed không hợp lệ (${label}): ${JSON.stringify(errors)}`);
  }
  return data;
}

function contentFor(name, category) {
  const base = seed.categoryContent[category] || { ingredients: '', usage: '' };
  const highlights = seed.activeHighlights.filter(([re]) => re.test(name)).map(([, text]) => `- ${text}`);
  const ingredients = highlights.length
    ? `Hoạt chất nổi bật:\n${highlights.join('\n')}\n\nThành phần đầy đủ:\n${base.ingredients}`
    : base.ingredients;
  return { ingredients, usage: base.usage };
}

function placeholderImages(brandName, category) {
  const [bg, fg] = seed.categoryColors[category] || ['f4f4f5', '27272a'];
  const text = encodeURIComponent(brandName);
  return [
    { url: `https://placehold.co/800x800/${bg}/${fg}/png?text=${text}`, publicId: null },
    { url: `https://placehold.co/800x800/${fg}/${bg}/png?text=${text}`, publicId: null },
  ];
}

// Upsert theo slug: chạy lại nhiều lần không tạo bản trùng và không đụng tới dữ liệu
// admin tự thêm. reset = true: xóa sạch sản phẩm, danh mục, thương hiệu trước khi seed.
export async function seedCatalog({ reset = false } = {}) {
  if (reset) {
    await Promise.all([Product.deleteMany({}), Category.deleteMany({}), Brand.deleteMany({})]);
  }

  const categoryIds = {};
  for (const c of seed.categories) {
    const data = mustBeValid(validateCategory, c, c.name);
    const doc = await Category.findOneAndUpdate(
      { slug: slugify(data.name) },
      { ...data, slug: slugify(data.name) },
      { upsert: true, returnDocument: 'after', runValidators: true }
    );
    categoryIds[c.key] = String(doc._id);
  }

  const brandIds = {};
  const brandNames = {};
  for (const b of seed.brands) {
    const data = mustBeValid(validateBrand, b, b.name);
    const doc = await Brand.findOneAndUpdate(
      { slug: slugify(data.name) },
      { ...data, slug: slugify(data.name) },
      { upsert: true, returnDocument: 'after', runValidators: true }
    );
    brandIds[b.key] = String(doc._id);
    brandNames[b.key] = b.name;
  }

  let created = 0;
  let updated = 0;
  for (const [name, brand, category, variants, skinTypes = []] of seed.products) {
    const body = {
      name,
      description: `${name} chính hãng ${brandNames[brand]}. Sản phẩm mẫu để phát triển và kiểm thử.`,
      ...contentFor(name, category),
      skinTypes,
      category: categoryIds[category],
      brand: brandIds[brand],
      images: placeholderImages(brandNames[brand], category),
      variants: variants.map(([vName, price, stock, compareAtPrice]) => ({
        name: vName,
        price,
        stock,
        compareAtPrice: compareAtPrice ?? null,
      })),
    };
    const data = mustBeValid(validateProduct, body, name);

    const existing = await Product.findOne({ slug: slugify(name) });
    if (existing) {
      // Giữ _id của biến thể cũ (khớp theo tên) để không làm hỏng giỏ hàng/đơn hàng
      const idByName = new Map(existing.variants.map((v) => [v.name, String(v._id)]));
      data.variants = data.variants.map((v) => ({ ...v, _id: idByName.get(v.name) }));
      await updateProduct(existing._id, { ...data, slug: existing.slug });
      // Số đã bán do đơn hàng thật cập nhật: chỉ đặt số mẫu khi còn 0, không ghi đè số thật
      if (!existing.soldCount) await Product.updateOne({ _id: existing._id }, { soldCount: seed.sampleSoldCount(name) });
      updated++;
    } else {
      const doc = await createProduct(data);
      await Product.updateOne({ _id: doc._id }, { soldCount: seed.sampleSoldCount(name) });
      created++;
    }
  }

  return {
    categories: seed.categories.length,
    brands: seed.brands.length,
    products: { created, updated, total: seed.products.length },
  };
}

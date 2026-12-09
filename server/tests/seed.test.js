import { describe, expect, it } from 'vitest';
import Product from '../src/models/catalog/Product.js';
import Category from '../src/models/catalog/Category.js';
import Brand from '../src/models/catalog/Brand.js';
import { seedCatalog } from '../scripts/seed-catalog.js';
import * as seed from '../scripts/seed-data.js';

describe('Script seed', () => {
  it('dữ liệu mẫu có 30–50 sản phẩm, mỗi sản phẩm thuộc brand/category có thật', () => {
    expect(seed.products.length).toBeGreaterThanOrEqual(30);
    expect(seed.products.length).toBeLessThanOrEqual(50);
    const brandKeys = new Set(seed.brands.map((b) => b.key));
    const catKeys = new Set(seed.categories.map((c) => c.key));
    for (const [name, brand, category] of seed.products) {
      expect(brandKeys.has(brand), name).toBe(true);
      expect(catKeys.has(category), name).toBe(true);
    }
  });

  it('seed vào DB qua validator + service: đủ số lượng, có biến thể và ảnh', async () => {
    const result = await seedCatalog();
    expect(result.products).toMatchObject({ created: seed.products.length, updated: 0 });
    expect(await Category.countDocuments()).toBe(seed.categories.length);
    expect(await Brand.countDocuments()).toBe(seed.brands.length);
    expect(await Product.countDocuments()).toBe(seed.products.length);

    const multi = await Product.countDocuments({ 'variants.1': { $exists: true } });
    expect(multi).toBeGreaterThan(20);
    const sample = await Product.findOne({ slug: 'nuoc-tay-trang-sensibio-h2o-cho-da-nhay-cam' });
    expect(sample.variants.map((v) => v.name)).toEqual(['100ml', '250ml', '500ml']);
    expect(sample.variants[2].compareAtPrice).toBe(550000);
    expect(sample.images).toHaveLength(2);
    expect(sample.minPrice).toBe(165000);
  });

  it('chạy lại: không tạo trùng, giữ _id biến thể', async () => {
    await seedCatalog();
    const before = await Product.findOne({ slug: 'serum-niacinamide-10-zinc-1' }).lean();
    const result = await seedCatalog();
    expect(result.products).toMatchObject({ created: 0, updated: seed.products.length });
    expect(await Product.countDocuments()).toBe(seed.products.length);
    const after = await Product.findOne({ slug: before.slug }).lean();
    expect(after.variants.map((v) => String(v._id))).toEqual(before.variants.map((v) => String(v._id)));
  });

  it('--reset xóa dữ liệu cũ (kể cả sản phẩm admin tự thêm)', async () => {
    await seedCatalog();
    const any = await Product.findOne();
    await Product.create({ ...any.toObject(), _id: undefined, slug: 'tu-them', variants: [{ name: 'x', sku: 'TU-THEM', price: 1 }] });
    await seedCatalog({ reset: true });
    expect(await Product.exists({ slug: 'tu-them' })).toBeNull();
    expect(await Product.countDocuments()).toBe(seed.products.length);
  });

  it('giai đoạn 3: loại da, thành phần, cách dùng, số đã bán', async () => {
    await seedCatalog();
    const skincare = await Category.find({ slug: { $in: ['sua-rua-mat', 'serum', 'kem-chong-nang'] } }, { _id: 1 });
    const missingSkin = await Product.countDocuments({
      category: { $in: skincare.map((c) => c._id) },
      'skinTypes.0': { $exists: false },
    });
    expect(missingSkin).toBe(0);
    expect(await Product.countDocuments({ skinTypes: 'dau' })).toBeGreaterThan(5);
    // Son, nước hoa, tóc không gắn loại da
    const son = await Product.findOne({ slug: 'son-kem-li-zero-velvet-tint' });
    expect(son.skinTypes).toEqual([]);

    const niacinamide = await Product.findOne({ slug: 'serum-niacinamide-10-zinc-1' });
    expect(niacinamide.ingredients).toMatch(/^Hoạt chất nổi bật:\n- Niacinamide/);
    expect(niacinamide.usage).toMatch(/serum|giọt/i);
    expect(await Product.countDocuments({ $or: [{ ingredients: '' }, { usage: '' }] })).toBe(0);
    expect(await Product.countDocuments({ soldCount: { $lt: 20 } })).toBe(0);
  });

  it('chạy lại không ghi đè số đã bán thật (khác 0)', async () => {
    await seedCatalog();
    await Product.updateOne({ slug: 'serum-niacinamide-10-zinc-1' }, { soldCount: 12345 });
    await seedCatalog();
    expect((await Product.findOne({ slug: 'serum-niacinamide-10-zinc-1' })).soldCount).toBe(12345);
  });
});

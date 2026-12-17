import { beforeEach, describe, expect, it, vi } from 'vitest';
import Product from '../src/models/catalog/Product.js';
import Category from '../src/models/catalog/Category.js';
import Brand from '../src/models/catalog/Brand.js';
import { seedCatalog } from '../scripts/seed-catalog.js';
import {
  extractPrice,
  keywordsOf,
  normalize,
  parsePrice,
  parseSearchArgs,
  parseSkinType,
} from '../src/services/ai/tools/productQuery.js';
import { getProduct, searchProducts, SEARCH_MAX_LIMIT } from '../src/services/ai/tools/products.tool.js';
import { getToolDefinitions, runTool, TOOL_NAMES } from '../src/services/ai/tools/index.js';
import { logger } from '../src/utils/logger.js';

const CATEGORIES = [
  { _id: 'c-srm', name: 'Sữa rửa mặt', slug: 'sua-rua-mat' },
  { _id: 'c-toner', name: 'Toner', slug: 'toner' },
  { _id: 'c-nuochoa', name: 'Nước hoa', slug: 'nuoc-hoa' },
  { _id: 'c-son', name: 'Son môi', slug: 'son-moi' },
  { _id: 'c-kcn', name: 'Kem chống nắng', slug: 'kem-chong-nang' },
  { _id: 'c-new', name: 'Mặt nạ giấy', slug: 'mat-na-giay' }, // danh mục admin tự thêm, không có alias
];
const BRANDS = [
  { _id: 'b-cocoon', name: 'Cocoon', slug: 'cocoon' },
  { _id: 'b-ord', name: 'The Ordinary', slug: 'the-ordinary' },
  { _id: 'b-lrp', name: 'La Roche-Posay', slug: 'la-roche-posay' },
];
const parse = (args) => parseSearchArgs(args, { categories: CATEGORIES, brands: BRANDS });

describe('productQuery: chuẩn hóa', () => {
  it('bỏ dấu, chữ thường, bỏ ký tự lạ', () => {
    expect(normalize('  Toner, da NHẠY-cảm!! ')).toBe('toner da nhay cam');
    expect(normalize('Đường')).toBe('duong');
  });

  it('loại da: key, nhãn tiếng Việt, chỉ phần sau chữ "da", tiếng Anh', () => {
    expect(parseSkinType('dau')).toBe('dau');
    expect(parseSkinType('nhay-cam')).toBe('nhay-cam');
    expect(parseSkinType('Da dầu')).toBe('dau');
    expect(parseSkinType('Da Hỗn Hợp')).toBe('hon-hop');
    expect(parseSkinType('dầu')).toBe('dau');
    expect(parseSkinType('nhạy cảm')).toBe('nhay-cam');
    expect(parseSkinType('oily')).toBe('dau');
    expect(parseSkinType('da mụn')).toBeNull();
    expect(parseSkinType('')).toBeNull();
    expect(parseSkinType(5)).toBeNull();
  });

  it('giá: số, "400k", "1tr", "1.5 triệu", "400.000đ", số nhỏ hiểu là nghìn', () => {
    expect(parsePrice(400000)).toBe(400000);
    expect(parsePrice(400)).toBe(400000);
    expect(parsePrice('400k')).toBe(400000);
    expect(parsePrice('400 nghìn')).toBe(400000);
    expect(parsePrice('1tr')).toBe(1000000);
    expect(parsePrice('1.5 triệu')).toBe(1500000);
    expect(parsePrice('1,5tr')).toBe(1500000);
    expect(parsePrice('400.000đ')).toBe(400000);
    expect(parsePrice('400,000 VND')).toBe(400000);
    expect(parsePrice('rẻ')).toBeNull();
    expect(parsePrice(-5)).toBeNull();
    expect(parsePrice(NaN)).toBeNull();
    expect(parsePrice({})).toBeNull();
  });

  it('khoảng giá trong câu', () => {
    expect(extractPrice('serum duoi 500k')).toEqual({ text: 'serum', maxPrice: 500000 });
    expect(extractPrice('kem tren 1tr')).toEqual({ text: 'kem', minPrice: 1000000 });
    expect(extractPrice('toner tu 200k den 400k')).toEqual({ text: 'toner', minPrice: 200000, maxPrice: 400000 });
    expect(extractPrice('toner 200k - 400k')).toMatchObject({ minPrice: 200000, maxPrice: 400000 });
    expect(extractPrice('tam 300k')).toEqual({ text: '', maxPrice: 300000 });
    expect(extractPrice('khong qua 250.000d')).toEqual({ text: '', maxPrice: 250000 });
  });

  it('không hiểu nhầm SPF50, 200ml, 10% là giá', () => {
    expect(extractPrice('kem chong nang spf50')).toEqual({ text: 'kem chong nang spf50' });
    expect(extractPrice('chai 200ml')).toEqual({ text: 'chai 200ml' });
    expect(extractPrice('niacinamide 10%')).toEqual({ text: 'niacinamide 10%' });
  });

  it('từ khóa: bỏ từ không mang nghĩa, số, trùng; tối đa 6 từ', () => {
    expect(keywordsOf('Cho mình hỏi nên dùng serum gì cho mụn ạ')).toEqual(['serum', 'mun']);
    expect(keywordsOf('mụn mụn 123 mụn.')).toEqual(['mun']);
    expect(keywordsOf('a1 b2 c3 d4 e5 f6 g7 h8')).toHaveLength(6);
  });
});

describe('productQuery: gỡ bộ lọc lẫn trong từ khóa', () => {
  it('"toner da nhạy cảm dưới 400k" -> danh mục + loại da + giá, không còn từ khóa', () => {
    const p = parse({ query: 'toner da nhạy cảm dưới 400k' });
    expect(p).toMatchObject({ skinType: 'nhay-cam', maxPrice: 400000, minPrice: null, terms: [], notes: [] });
    expect(p.category.slug).toBe('toner');
  });

  it('tham số riêng của model được ưu tiên hơn chữ trong từ khóa', () => {
    const p = parse({ query: 'sữa rửa mặt da khô dưới 200k', skinType: 'dau', maxPrice: 400000 });
    expect(p.skinType).toBe('dau');
    expect(p.maxPrice).toBe(400000);
    expect(p.category.slug).toBe('sua-rua-mat');
  });

  it('chữ chỉ loại da còn sót trong từ khóa bị bỏ khi đã lọc loại da', () => {
    const p = parse({ query: 'sữa rửa mặt dầu', skinType: 'dau' });
    expect(p.terms).toEqual([]);
  });

  it('"nước hoa hồng" là Toner, không phải Nước hoa', () => {
    expect(parse({ query: 'nước hoa hồng' }).category.slug).toBe('toner');
    expect(parse({ query: 'nước hoa nữ' }).category.slug).toBe('nuoc-hoa');
  });

  it('cách gọi khác: "gel rửa mặt", "chống nắng"; "son" là nguyên từ', () => {
    expect(parse({ query: 'gel rửa mặt' }).category.slug).toBe('sua-rua-mat');
    expect(parse({ query: 'chống nắng cho da dầu' })).toMatchObject({ skinType: 'dau', category: { slug: 'kem-chong-nang' } });
    expect(parse({ query: 'sonic' }).category).toBeNull();
  });

  it('danh mục admin tự thêm vẫn nhận theo tên', () => {
    expect(parse({ query: 'mặt nạ giấy cấp ẩm' }).category.slug).toBe('mat-na-giay');
  });

  it('thương hiệu trong từ khóa và trong tham số; "Ordinary" thiếu "The" vẫn nhận', () => {
    const p = parse({ query: 'son cocoon' });
    expect(p.category.slug).toBe('son-moi');
    expect(p.brand.slug).toBe('cocoon');
    expect(parse({ query: 'serum', brand: 'ordinary' }).brand.slug).toBe('the-ordinary');
    expect(parse({ brand: 'la roche posay' }).brand.slug).toBe('la-roche-posay');
  });

  it('giá trị không hiểu -> bỏ qua kèm ghi chú cho model', () => {
    const p = parse({ skinType: 'da mụn', category: 'Bàn chải', brand: 'Chanel', maxPrice: 'rẻ' });
    expect(p).toMatchObject({ skinType: null, category: null, brand: null, maxPrice: null });
    expect(p.notes).toHaveLength(4);
    expect(p.notes.join(' ')).toMatch(/Chanel/);
  });

  it('giá 0 (model điền cho đủ trường) = không lọc, không ghi chú', () => {
    expect(parse({ minPrice: 0, maxPrice: '0' })).toMatchObject({ minPrice: null, maxPrice: null, notes: [] });
  });

  it('giá thấp nhất lớn hơn giá cao nhất -> tự đổi chỗ', () => {
    expect(parse({ minPrice: 500000, maxPrice: 200000 })).toMatchObject({ minPrice: 200000, maxPrice: 500000 });
  });

  it('minPrice = maxPrice ("tầm 400k") -> hiểu là ngân sách tối đa', () => {
    expect(parse({ minPrice: 400000, maxPrice: '400k' })).toMatchObject({ minPrice: null, maxPrice: 400000 });
  });

  it('không có tham số nào -> không lọc gì', () => {
    expect(parse({})).toMatchObject({ skinType: null, category: null, brand: null, terms: [], notes: [] });
    expect(parse(undefined)).toMatchObject({ terms: [] });
  });
});

describe('tool trên dữ liệu thật (51 sản phẩm seed)', () => {
  beforeEach(async () => {
    await seedCatalog();
  });

  const names = (r) => r.products.map((p) => p.name);

  describe('search_products', () => {
    it('câu hỏi mẫu: sữa rửa mặt, da dầu, dưới 400k', async () => {
      const r = await searchProducts({ query: 'sữa rửa mặt dầu', skinType: 'dau', maxPrice: 400000 });

      expect(r.appliedFilters).toEqual({ skinType: 'Da dầu', category: 'Sữa rửa mặt', maxPrice: 400000 });
      expect(names(r)).toEqual(
        expect.arrayContaining(['Gel rửa mặt bí đao Cocoon', 'Sữa rửa mặt tạo bọt Effaclar cho da dầu mụn'])
      );
      for (const p of r.products) {
        expect(p.category).toBe('Sữa rửa mặt');
        expect(p.skinTypes).toContain('Da dầu');
        expect(p.priceFrom).toBeLessThanOrEqual(400000);
      }
      // Sữa rửa mặt cho da khô không được lọt vào
      expect(names(r)).not.toContain('Sữa rửa mặt Hydrating Cleanser cho da khô');
    });

    it('có giới hạn giá: dung tích vừa túi tiền được kể trước', async () => {
      const r = await searchProducts({ query: 'Effaclar', maxPrice: 400000 });
      const effaclar = r.products.find((p) => p.name.includes('Effaclar') && p.category === 'Sữa rửa mặt');
      expect(effaclar.variants[0]).toEqual({ name: '200ml', price: 395000 });
    });

    it('xếp theo số từ khóa khớp: "niacinamide zinc" đưa sản phẩm khớp cả 2 từ lên đầu', async () => {
      const r = await searchProducts({ query: 'niacinamide zinc' });
      expect(names(r)[0]).toBe('Serum Niacinamide 10% + Zinc 1%');
      expect(names(r)).toContain('Serum 10% Niacinamide Booster');
      expect(r.note).toBeUndefined();
    });

    it('khớp đầu từ, không cần gõ dấu: "niacin" ra niacinamide', async () => {
      const r = await searchProducts({ query: 'niacin' });
      expect(names(r).every((n) => /niacinamide/i.test(n))).toBe(true);
      expect(r.products.length).toBe(2);
    });

    it('không khớp từ khóa trong bộ lọc -> gợi ý cùng bộ lọc, ghi chú + gợi ý bỏ giới hạn giá', async () => {
      // Shop có "Serum Effaclar Serum giảm mụn" nhưng giá 990k
      const r = await searchProducts({ query: 'serum giảm mụn', maxPrice: 500000 });

      expect(r.products.length).toBeGreaterThan(0);
      expect(r.products.every((p) => p.category === 'Serum' && p.priceFrom <= 500000)).toBe(true);
      expect(r.note).toMatch(/Không có sản phẩm khớp từ khóa/);
      expect(r.hints).toEqual(['Bỏ giới hạn giá thì có 1 sản phẩm khớp từ khóa']);
    });

    it('không có sản phẩm -> danh sách rỗng, cấm bịa, gợi ý bỏ bộ lọc', async () => {
      const r = await searchProducts({ query: 'son cocoon' });
      expect(r.products).toEqual([]);
      expect(r.note).toMatch(/Không được tự bịa/);
      expect(r.hints).toEqual(['Bỏ thương hiệu thì có 3 sản phẩm']);

      const cheap = await searchProducts({ query: 'kem chống nắng dưới 100k' });
      expect(cheap.products).toEqual([]);
      expect(cheap.hints).toEqual(['Bỏ giới hạn giá thì có 5 sản phẩm']);
    });

    it('"dầu gội cho da đầu dầu": "da đầu" không bị hiểu là loại da, vẫn ra dầu gội', async () => {
      const r = await searchProducts({ query: 'dầu gội cho da đầu dầu' });
      expect(r.appliedFilters).toEqual({ category: 'Chăm sóc tóc' });
      expect(names(r)).toContain('Dầu gội bưởi Cocoon giảm gãy rụng');
      expect(r.note).toBeUndefined();
    });

    it('model tự điền loại da cho tóc / nước hoa -> bỏ lọc loại da', async () => {
      const hair = await searchProducts({ query: 'dầu gội', skinType: 'dau' });
      expect(hair.appliedFilters.skinType).toBeUndefined();
      expect(names(hair)).toContain('Dầu gội bưởi Cocoon giảm gãy rụng');

      const perfume = await searchProducts({ category: 'Nước hoa', skinType: 'kho' });
      expect(perfume.appliedFilters).toEqual({ category: 'Nước hoa' });
      expect(perfume.products.length).toBe(5);
      expect(perfume.products.every((p) => p.category === 'Nước hoa')).toBe(true);
    });

    it('"dầu gội trị gàu" ra dầu gội sạch gàu', async () => {
      const r = await searchProducts({ query: 'dầu gội trị gàu' });
      expect(names(r)[0]).toBe('Dầu gội sạch gàu bạc hà My Hair Recipe');
      expect(r.note).toBeUndefined();
    });

    it('"nước hoa nam dưới 1tr5" chỉ ra nước hoa nam vừa túi tiền', async () => {
      const r = await searchProducts({ query: 'nước hoa nam dưới 1.5tr' });
      expect(r.appliedFilters).toEqual({ category: 'Nước hoa', maxPrice: 1500000, keywords: ['nam'] });
      expect(names(r)).toEqual(['Nước hoa nam CK Eternity for Men EDT']);
    });

    it('danh mục cho da vẫn lọc theo loại da', async () => {
      const r = await searchProducts({ query: 'sữa rửa mặt', skinType: 'kho' });
      expect(r.appliedFilters.skinType).toBe('Da khô');
      expect(r.products.every((p) => p.skinTypes.includes('Da khô'))).toBe(true);
    });

    it('không trả sản phẩm đang ẩn hoặc hết hàng', async () => {
      const hidden = await Product.findOneAndUpdate({ name: 'Gel rửa mặt bí đao Cocoon' }, { isActive: false });
      await Product.updateOne(
        { name: 'Sữa rửa mặt trà xanh Green Tea Foam' },
        { $set: { 'variants.$[].stock': 0, totalStock: 0 } }
      );
      const r = await searchProducts({ query: 'sữa rửa mặt', skinType: 'dau' });
      expect(names(r)).not.toContain(hidden.name);
      expect(names(r)).not.toContain('Sữa rửa mặt trà xanh Green Tea Foam');
      expect(r.products.length).toBeGreaterThan(0);
    });

    it('dung tích hết hàng không được kể', async () => {
      const p = await Product.findOne({ name: 'Gel rửa mặt bí đao Cocoon' });
      p.variants[0].stock = 0; // 140ml hết
      await p.save();
      const r = await searchProducts({ query: 'bí đao', category: 'Sữa rửa mặt' });
      expect(r.products[0].variants).toEqual([{ name: '310ml', price: 295000 }]);
    });

    it('dữ liệu trả về gọn: không có mô tả / thành phần, có link + ảnh cho thẻ sản phẩm', async () => {
      const r = await searchProducts({ query: 'serum' });
      const p = r.products[0];
      expect(Object.keys(p).sort()).toEqual(
        ['brand', 'category', 'image', 'name', 'priceFrom', 'priceTo', 'rating', 'skinTypes', 'slug', 'url', 'variants'].sort()
      );
      expect(p).not.toHaveProperty('description');
      expect(p).not.toHaveProperty('searchName');
      expect(p.url).toBe(`/products/${p.slug}`);
      expect(p.variants.length).toBeLessThanOrEqual(4);
      // 5 sản phẩm vẫn dưới ~2.500 ký tự (model chạy máy chỉ đọc khoảng 8.000 token)
      expect(JSON.stringify(r).length).toBeLessThan(2500);
    });

    it('mặc định 5 sản phẩm, tối đa 8, xếp bán chạy trước', async () => {
      expect((await searchProducts({})).products).toHaveLength(5);
      expect((await searchProducts({ limit: 50 })).products).toHaveLength(SEARCH_MAX_LIMIT);
      const sold = (await searchProducts({ limit: 8 })).products.map((p) => p.slug);
      const top = await Product.find({ isActive: true }).sort({ soldCount: -1, _id: -1 }).limit(8).lean();
      expect(sold).toEqual(top.map((p) => p.slug));
    });

    it('sắp xếp giá tăng dần; sort lạ thì về bán chạy', async () => {
      const r = await searchProducts({ category: 'Toner', sort: 'price-asc' });
      const prices = r.products.map((p) => p.priceFrom);
      expect(prices).toEqual([...prices].sort((a, b) => a - b));
      await expect(searchProducts({ sort: '$where' })).resolves.toHaveProperty('products');
    });

    it('cảnh báo khi model gửi giá trị không hiểu', async () => {
      const r = await searchProducts({ query: 'toner', brand: 'Chanel' });
      expect(r.warnings).toEqual(['Cửa hàng không có thương hiệu "Chanel", đã bỏ qua']);
      expect(r.products.length).toBeGreaterThan(0);
    });

    it('chuỗi lạ / ký tự đặc biệt không làm lỗi truy vấn', async () => {
      for (const query of ['.*', '(((', '$ne', '[a-z]+', '\\', '{"$gt":""}']) {
        await expect(searchProducts({ query })).resolves.toHaveProperty('products');
      }
    });
  });

  describe('get_product', () => {
    it('theo slug: mô tả, thành phần, cách dùng (đã cắt ngắn), mọi dung tích kèm còn hàng', async () => {
      const product = await Product.findOne({ name: 'Nước tẩy trang Sensibio H2O cho da nhạy cảm' });
      product.variants[0].stock = 0;
      await product.save();

      const d = await getProduct({ slug: product.slug });

      expect(d).toMatchObject({
        slug: product.slug,
        name: product.name,
        brand: 'Bioderma',
        category: 'Tẩy trang',
        skinTypes: ['Da nhạy cảm', 'Da khô', 'Da thường'],
        url: `/products/${product.slug}`,
      });
      expect(d.variants).toEqual([
        { name: '100ml', price: 165000, inStock: false },
        { name: '250ml', price: 315000, inStock: true },
        { name: '500ml', price: 495000, compareAtPrice: 550000, inStock: true },
      ]);
      expect(d.description.length).toBeLessThanOrEqual(501);
      expect(d.ingredients.length).toBeGreaterThan(0);
      expect(d.usage.length).toBeGreaterThan(0);
    });

    it('văn bản dài bị cắt ngắn, có dấu …', async () => {
      const product = await Product.findOne({ name: 'Toner bí đao Cocoon' });
      await Product.updateOne({ _id: product._id }, { description: 'a'.repeat(3000) });
      const d = await getProduct({ slug: product.slug });
      expect(d.description).toHaveLength(501);
      expect(d.description.endsWith('…')).toBe(true);
    });

    it('model gửi tên thay cho slug vẫn tìm được', async () => {
      expect((await getProduct({ slug: 'Toner không cồn Supple Preparation' })).name).toBe(
        'Toner không cồn Supple Preparation'
      );
      expect((await getProduct({ name: 'supple preparation' })).name).toBe('Toner không cồn Supple Preparation');
    });

    it('model tự đoán slug gần đúng: khớp từ 2/3 số từ trở lên thì vẫn tìm được', async () => {
      // slug thật: kem-duong-phuc-hoi-cicaplast-baume-b5 (chạy thật model đoán "cicaplast-baume-b5plus")
      expect((await getProduct({ slug: 'cicaplast-baume-b5plus' })).name).toBe('Kem dưỡng phục hồi Cicaplast Baume B5+');
      expect((await getProduct({ slug: 'cicaplast-baume-b5-plus' })).name).toBe('Kem dưỡng phục hồi Cicaplast Baume B5+');
    });

    it('nhiều sản phẩm khớp ngang nhau -> không đoán', async () => {
      // "Toner bí đao Cocoon" và "Gel rửa mặt bí đao Cocoon" đều khớp "bi dao cocoon"
      await expect(getProduct({ slug: 'bi-dao-cocoon' })).rejects.toMatchObject({ statusCode: 404 });
    });

    it('tên gần giống nhưng không khớp nguyên từ -> 404, không đoán bừa', async () => {
      await expect(getProduct({ slug: 'khong-co' })).rejects.toMatchObject({ statusCode: 404 });
      await expect(getProduct({ slug: 'toner xyz' })).rejects.toMatchObject({ statusCode: 404 });
    });

    it('sản phẩm đang ẩn -> 404', async () => {
      const p = await Product.findOneAndUpdate({ name: 'Toner bí đao Cocoon' }, { isActive: false });
      await expect(getProduct({ slug: p.slug })).rejects.toMatchObject({ statusCode: 404 });
    });

    it('thiếu slug -> 400', async () => {
      await expect(getProduct({})).rejects.toMatchObject({ statusCode: 400 });
      await expect(getProduct({ slug: '   ' })).rejects.toMatchObject({ statusCode: 400 });
    });
  });

  describe('runTool', () => {
    it('chạy đúng tool, trả { ok, data }', async () => {
      const r = await runTool({ name: 'search_products', arguments: { query: 'toner' } });
      expect(r.ok).toBe(true);
      expect(r.data.products.length).toBeGreaterThan(0);
    });

    it('lỗi 4xx của tool -> trả lỗi cho model, không throw', async () => {
      expect(await runTool({ name: 'get_product', arguments: { slug: 'khong-co' } })).toEqual({
        ok: false,
        error: 'Không tìm thấy sản phẩm "khong-co" đang bán. Hãy gọi search_products để lấy đúng slug.',
      });
    });
  });
});

describe('runTool: lỗi do model', () => {
  it('tool không tồn tại -> liệt kê tool dùng được', async () => {
    const r = await runTool({ name: 'delete_order', arguments: {} });
    expect(r.ok).toBe(false);
    expect(r.error).toContain('search_products, get_product');
    expect((await runTool(undefined)).ok).toBe(false);
  });

  it('tham số hỏng (null từ provider) / không phải object -> yêu cầu gọi lại', async () => {
    for (const args of [null, 'chuỗi', [1, 2], undefined]) {
      const r = await runTool({ name: 'search_products', arguments: args });
      expect(r).toEqual({ ok: false, error: 'Tham số không phải JSON object hợp lệ, hãy gọi lại' });
    }
  });

  it('lỗi hệ thống (DB hỏng) -> câu chung chung, không lộ chi tiết, có ghi log', async () => {
    const spy = vi.spyOn(Category, 'find').mockImplementation(() => {
      throw new Error('connection pool closed: secret-host:27017');
    });
    const log = vi.spyOn(logger, 'error').mockImplementation(() => {});
    const r = await runTool({ name: 'search_products', arguments: { query: 'toner' } });
    expect(r).toEqual({ ok: false, error: 'Lỗi hệ thống khi chạy tool, hãy xin lỗi khách và thử lại sau' });
    expect(log).toHaveBeenCalled();
    spy.mockRestore();
    log.mockRestore();
  });

  it('định nghĩa tool gửi cho model: đủ tên, mô tả, JSON Schema', () => {
    const defs = getToolDefinitions();
    expect(defs.map((d) => d.name)).toEqual(TOOL_NAMES);
    expect(TOOL_NAMES).toEqual(['search_products', 'get_product']);
    for (const d of defs) {
      expect(d.description.length).toBeGreaterThan(20);
      expect(d.parameters.type).toBe('object');
    }
    const skin = defs[0].parameters.properties.skinType.enum;
    expect(skin).toEqual(['dau', 'kho', 'hon-hop', 'nhay-cam', 'thuong']);
  });
});

// Brand được import để chắc model đã đăng ký trước khi seed (populate cần model Brand)
void Brand;

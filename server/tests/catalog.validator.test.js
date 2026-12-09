import { describe, expect, it } from 'vitest';
import {
  parseListQuery,
  validateBrand,
  validateCategory,
  validateProduct,
  validateProductStatus,
} from '../src/validators/catalog/catalog.validator.js';
import { slugify } from '../src/utils/slugify.js';
import { cloudImage } from './helpers.js';

const ID = '507f1f77bcf86cd799439011';
const base = () => ({
  name: 'Serum B5',
  category: ID,
  brand: ID,
  variants: [{ name: '30ml', price: 250000, stock: 5 }],
});

describe('slugify', () => {
  it('bỏ dấu tiếng Việt, đổi đ, gộp ký tự đặc biệt', () => {
    expect(slugify('Kem Chống Nắng  Đặc biệt!! 50ml')).toBe('kem-chong-nang-dac-biet-50ml');
    expect(slugify("Paula's Choice")).toBe('paula-s-choice');
    expect(slugify('---')).toBe('');
  });
});

describe('validateCategory / validateBrand', () => {
  it('trim và chỉ giữ field cho phép', () => {
    const { errors, data } = validateCategory({ name: '  Serum ', description: ' x ', slug: 'hack', _id: 'x' });
    expect(errors).toEqual({});
    expect(data).toEqual({ name: 'Serum', description: 'x' });
  });

  it('báo lỗi tên trống, quá dài, không có chữ/số', () => {
    expect(validateCategory({}).errors.name).toMatch(/Vui lòng nhập/);
    expect(validateCategory({ name: 'a'.repeat(61) }).errors.name).toMatch(/tối đa 60/);
    expect(validateCategory({ name: '!!!' }).errors.name).toMatch(/chữ hoặc số/);
    expect(validateCategory({ name: { $ne: '' } }).errors.name).toBeDefined();
  });

  it('logo của brand phải là ảnh https thuộc thư mục shop', () => {
    expect(validateBrand({ name: 'A', logo: cloudImage(1) }).errors).toEqual({});
    expect(validateBrand({ name: 'A', logo: { url: 'http://x.com/a.png' } }).errors.logo).toMatch(/https/);
    expect(
      validateBrand({ name: 'A', logo: { url: 'https://x.com/a.png', publicId: 'other/abc' } }).errors.logo
    ).toMatch(/không thuộc/);
    expect(validateBrand({ name: 'A', logo: { url: 'https://x.com/a.png' } }).data.logo.publicId).toBeNull();
  });
});

describe('validateProduct', () => {
  it('body hợp lệ -> không lỗi, isActive mặc định true, SKU in hoa', () => {
    const { errors, data } = validateProduct({
      ...base(),
      variants: [{ name: '30ml', sku: 'ab-30', price: '250000', stock: '' }],
    });
    expect(errors).toEqual({});
    expect(data.isActive).toBe(true);
    expect(data.variants[0]).toMatchObject({ sku: 'AB-30', price: 250000, stock: 0, compareAtPrice: null });
  });

  it('bỏ field lạ (minPrice, totalStock...)', () => {
    const { data } = validateProduct({ ...base(), minPrice: 1, totalStock: 999, role: 'x' });
    expect(data).not.toHaveProperty('minPrice');
    expect(data).not.toHaveProperty('totalStock');
  });

  it('thiếu tên, danh mục, thương hiệu, biến thể', () => {
    const { errors } = validateProduct({});
    expect(Object.keys(errors).sort()).toEqual(['brand', 'category', 'name', 'variants']);
  });

  it('id danh mục/thương hiệu sai định dạng', () => {
    const { errors } = validateProduct({ ...base(), category: 'abc', brand: { $gt: '' } });
    expect(errors.category).toMatch(/không hợp lệ/);
    expect(errors.brand).toBeDefined();
  });

  it('lỗi từng biến thể theo key variants.i.field', () => {
    const { errors } = validateProduct({
      ...base(),
      variants: [
        { name: '', price: -1 },
        { name: '50ml', price: 1.5, stock: -2 },
        { name: '100ml', price: 'abc', compareAtPrice: 100 },
        { name: '200ml', price: 500, compareAtPrice: 400, sku: 'có dấu' },
      ],
    });
    expect(errors['variants.0.name']).toBeDefined();
    expect(errors['variants.0.price']).toBeDefined();
    expect(errors['variants.1.price']).toMatch(/số nguyên/);
    expect(errors['variants.1.stock']).toBeDefined();
    expect(errors['variants.2.price']).toBeDefined();
    expect(errors['variants.3.compareAtPrice']).toMatch(/lớn hơn/);
    expect(errors['variants.3.sku']).toBeDefined();
  });

  it('trùng tên biến thể (không phân biệt hoa thường) hoặc trùng SKU', () => {
    const { errors } = validateProduct({
      ...base(),
      variants: [
        { name: '50ml', sku: 'A', price: 1 },
        { name: '50ML', sku: 'a', price: 2 },
      ],
    });
    expect(errors['variants.1.name']).toMatch(/trùng/);
    expect(errors['variants.1.sku']).toMatch(/trùng/);
  });

  it('giới hạn số biến thể và số ảnh', () => {
    const variants = Array.from({ length: 21 }, (_, i) => ({ name: `${i}ml`, price: 1 }));
    expect(validateProduct({ ...base(), variants }).errors.variants).toMatch(/Tối đa 20/);
    const images = Array.from({ length: 11 }, (_, i) => cloudImage(i));
    expect(validateProduct({ ...base(), images }).errors.images).toMatch(/Tối đa 10/);
  });

  it('ảnh: phải https, publicId đúng thư mục, không trùng', () => {
    const { errors } = validateProduct({
      ...base(),
      images: [{ url: 'javascript:alert(1)' }, { url: 'https://x.com/a.png', publicId: 'khac/a' }],
    });
    expect(errors['images.0']).toBeDefined();
    expect(errors['images.1']).toMatch(/không thuộc/);
    expect(validateProduct({ ...base(), images: [cloudImage(1), cloudImage(1)] }).errors.images).toMatch(/trùng/);
  });

  it('_id biến thể sai định dạng bị báo lỗi, rỗng thì bỏ qua', () => {
    expect(validateProduct({ ...base(), variants: [{ _id: 'x', name: 'a', price: 1 }] }).errors['variants.0._id']).toBeDefined();
    const { data } = validateProduct({ ...base(), variants: [{ _id: '', name: 'a', price: 1 }] });
    expect(data.variants[0]).not.toHaveProperty('_id');
  });

  it('slug tùy chọn được chuẩn hóa', () => {
    expect(validateProduct({ ...base(), slug: ' Serum Đẹp ' }).data.slug).toBe('serum-dep');
    expect(validateProduct({ ...base(), slug: '!!!' }).errors.slug).toBeDefined();
  });

  it('isActive phải là boolean', () => {
    expect(validateProduct({ ...base(), isActive: 'false' }).errors.isActive).toBeDefined();
    expect(validateProduct({ ...base(), isActive: false }).data.isActive).toBe(false);
    expect(validateProductStatus({ isActive: 1 }).errors.isActive).toBeDefined();
  });
});

describe('parseListQuery', () => {
  it('giá trị mặc định và giới hạn', () => {
    expect(parseListQuery({})).toEqual({
      page: 1, limit: 20, q: '', sort: 'newest', category: [], brand: [], skin: [],
      minPrice: null, maxPrice: null, status: 'all',
    });
    expect(parseListQuery({ page: '-3', limit: '9999', sort: 'evil' })).toMatchObject({ page: 1, limit: 100, sort: 'newest' });
    expect(parseListQuery({ limit: '100' }, { maxLimit: 48 }).limit).toBe(48);
  });

  it('bỏ qua query dạng object (chống NoSQL injection)', () => {
    const r = parseListQuery({ q: { $regex: '.*' }, category: { $ne: null }, sort: '__proto__' });
    expect(r.q).toBe('');
    expect(r.category).toEqual([]);
    expect(r.sort).toBe('newest');
    const r2 = parseListQuery({ brand: [{ $gt: '' }, 'cocoon'], minPrice: { $gt: 0 }, skin: { $ne: 1 } });
    expect(r2).toMatchObject({ brand: ['cocoon'], minPrice: null, skin: [] });
  });

  it('nhiều giá trị: phân tách bằng dấu phẩy hoặc lặp tham số, bỏ trùng, chữ thường', () => {
    expect(parseListQuery({ brand: 'Cocoon, klairs,,cocoon' }).brand).toEqual(['cocoon', 'klairs']);
    expect(parseListQuery({ brand: ['cocoon', 'dior,lrp'] }).brand).toEqual(['cocoon', 'dior', 'lrp']);
    expect(parseListQuery({ category: 'serum' }).category).toEqual(['serum']);
    expect(parseListQuery({ brand: Array.from({ length: 30 }, (_, i) => `b${i}`).join(',') }).brand).toHaveLength(20);
  });

  it('loại da: chỉ giữ key hợp lệ', () => {
    expect(parseListQuery({ skin: 'dau,nhay-cam,xyz' }).skin).toEqual(['dau', 'nhay-cam']);
  });

  it('khoảng giá: số nguyên >= 0, sai thì bỏ qua, nhập ngược thì đảo lại', () => {
    expect(parseListQuery({ minPrice: '100000', maxPrice: '500000' })).toMatchObject({ minPrice: 100000, maxPrice: 500000 });
    expect(parseListQuery({ minPrice: '500000', maxPrice: '100000' })).toMatchObject({ minPrice: 100000, maxPrice: 500000 });
    expect(parseListQuery({ minPrice: '-5', maxPrice: '1e9' })).toMatchObject({ minPrice: null, maxPrice: null });
    expect(parseListQuery({ minPrice: '0' }).minPrice).toBe(0);
    expect(parseListQuery({ maxPrice: '99999999999' }).maxPrice).toBeNull();
  });

  it('sort best-selling hợp lệ', () => {
    expect(parseListQuery({ sort: 'best-selling' }).sort).toBe('best-selling');
  });
});

describe('validateProduct: loại da, thành phần, cách dùng', () => {
  it('nhận loại da hợp lệ, bỏ trùng; thiếu -> []', () => {
    expect(validateProduct({ ...base(), skinTypes: ['dau', 'dau', 'kho'] }).data.skinTypes).toEqual(['dau', 'kho']);
    expect(validateProduct(base()).data.skinTypes).toEqual([]);
  });

  it('loại da sai -> lỗi', () => {
    expect(validateProduct({ ...base(), skinTypes: ['da-xanh'] }).errors.skinTypes).toBeDefined();
    expect(validateProduct({ ...base(), skinTypes: 'dau' }).errors.skinTypes).toBeDefined();
    expect(validateProduct({ ...base(), skinTypes: [{ $ne: 1 }] }).errors.skinTypes).toBeDefined();
  });

  it('thành phần, cách dùng: trim, tối đa 5000 ký tự', () => {
    const { data } = validateProduct({ ...base(), ingredients: '  Aqua  ', usage: ' Thoa đều ' });
    expect(data).toMatchObject({ ingredients: 'Aqua', usage: 'Thoa đều' });
    const { errors } = validateProduct({ ...base(), ingredients: 'x'.repeat(5001), usage: 'y'.repeat(5001) });
    expect(errors).toHaveProperty('ingredients');
    expect(errors).toHaveProperty('usage');
  });

  it('client không tự đặt được soldCount', () => {
    expect(validateProduct({ ...base(), soldCount: 99999 }).data).not.toHaveProperty('soldCount');
  });
});

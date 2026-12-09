import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import Product from '../src/models/catalog/Product.js';
import { createBrandDoc, createCategoryDoc } from './helpers.js';

// Bộ dữ liệu nhỏ để kiểm tra lọc / sắp xếp / liên quan của Giai đoạn 3
let cats;
let brands;
let n = 0;
async function mk(name, { category, brand, prices = [100000], skin = [], sold = 0, isActive = true, extra = {} }) {
  n += 1;
  const p = await Product.create({
    name,
    slug: name.toLowerCase().replace(/\s+/g, '-'),
    category: cats[category]._id,
    brand: brands[brand]._id,
    skinTypes: skin,
    isActive,
    description: `Mô tả ${name}`,
    ingredients: `Thành phần ${name}`,
    usage: `Cách dùng ${name}`,
    variants: prices.map((price, i) => ({ name: `${i + 1}0ml`, sku: `SKU-${n}-${i}`, price })),
    ...extra,
  });
  if (sold) await Product.updateOne({ _id: p._id }, { soldCount: sold });
  return p;
}

const names = (res) => res.body.items.map((p) => p.name);
const get = (qs) => request(app).get(`/api/products?${qs}`);

beforeEach(async () => {
  n = 0;
  cats = { serum: await createCategoryDoc('Serum'), toner: await createCategoryDoc('Toner'), son: await createCategoryDoc('Son môi') };
  brands = { cocoon: await createBrandDoc('Cocoon'), klairs: await createBrandDoc('Klairs'), dior: await createBrandDoc('Dior') };

  await mk('Serum Bi Dao', { category: 'serum', brand: 'cocoon', prices: [150000, 300000], skin: ['dau', 'hon-hop'], sold: 500 });
  await mk('Serum Nghe', { category: 'serum', brand: 'cocoon', prices: [250000], skin: ['thuong', 'hon-hop'], sold: 100 });
  await mk('Serum Vitamin', { category: 'serum', brand: 'klairs', prices: [400000], skin: ['nhay-cam', 'kho'], sold: 900 });
  await mk('Toner Klairs', { category: 'toner', brand: 'klairs', prices: [350000], skin: ['nhay-cam', 'kho', 'thuong'], sold: 300 });
  await mk('Toner Cocoon', { category: 'toner', brand: 'cocoon', prices: [175000, 295000], skin: ['dau'], sold: 50 });
  await mk('Son Dior', { category: 'son', brand: 'dior', prices: [1150000], sold: 700 });
  await mk('Serum An', { category: 'serum', brand: 'cocoon', prices: [100000], skin: ['dau'], sold: 9999, isActive: false });
});

describe('GET /api/products: lọc', () => {
  it('?brand=cocoon&skin=dau (ví dụ trong yêu cầu)', async () => {
    const res = await get('brand=cocoon&skin=dau&sort=name-asc');
    expect(names(res)).toEqual(['Serum Bi Dao', 'Toner Cocoon']); // không có sản phẩm ẩn
  });

  it('nhiều thương hiệu = HOẶC (dấu phẩy hoặc lặp tham số)', async () => {
    expect((await get('brand=klairs,dior')).body.total).toBe(3);
    expect((await get('brand=klairs&brand=dior')).body.total).toBe(3);
  });

  it('nhiều loại da = HOẶC; sản phẩm không có loại da (son) bị loại khi lọc', async () => {
    const res = await get('skin=kho,dau&sort=name-asc');
    expect(names(res)).toEqual(['Serum Bi Dao', 'Serum Vitamin', 'Toner Cocoon', 'Toner Klairs']);
  });

  it('kết hợp danh mục + thương hiệu + loại da (các nhóm = VÀ)', async () => {
    const res = await get('category=serum&brand=cocoon,klairs&skin=hon-hop&sort=name-asc');
    expect(names(res)).toEqual(['Serum Bi Dao', 'Serum Nghe']);
  });

  it('khoảng giá: có ít nhất một biến thể có thể rơi vào khoảng', async () => {
    // Serum Bi Dao 150k-300k giao với 280k-320k
    let res = await get('minPrice=280000&maxPrice=320000&sort=name-asc');
    expect(names(res)).toEqual(['Serum Bi Dao', 'Toner Cocoon']);
    res = await get('minPrice=1000000');
    expect(names(res)).toEqual(['Son Dior']);
    res = await get('maxPrice=200000&sort=price-asc');
    expect(names(res)).toEqual(['Serum Bi Dao', 'Toner Cocoon']);
  });

  it('một slug không tồn tại trong danh sách vẫn lọc theo slug còn lại; tất cả không tồn tại -> rỗng', async () => {
    expect((await get('brand=dior,khong-co')).body.total).toBe(1);
    expect((await get('brand=khong-co,cung-khong')).body).toMatchObject({ items: [], total: 0 });
  });

  it('tìm kiếm kết hợp bộ lọc', async () => {
    const res = await get('q=serum&brand=klairs');
    expect(names(res)).toEqual(['Serum Vitamin']);
  });
});

describe('GET /api/products: sắp xếp, dữ liệu trả về', () => {
  it('best-selling: theo số đã bán giảm dần', async () => {
    const res = await get('sort=best-selling&limit=3');
    expect(names(res)).toEqual(['Serum Vitamin', 'Son Dior', 'Serum Bi Dao']);
    expect(res.body.items[0].soldCount).toBe(900);
  });

  it('danh sách không kèm mô tả / thành phần / cách dùng (giảm dung lượng), có skinTypes', async () => {
    const item = (await get('brand=dior')).body.items[0];
    expect(item).not.toHaveProperty('description');
    expect(item).not.toHaveProperty('ingredients');
    expect(item).not.toHaveProperty('usage');
    expect(item).toMatchObject({ name: 'Son Dior', skinTypes: [], brand: { name: 'Dior', slug: 'dior' } });
  });

  it('trang chi tiết có đủ mô tả, thành phần, cách dùng, loại da', async () => {
    const res = await request(app).get('/api/products/serum-bi-dao');
    expect(res.body.product).toMatchObject({
      description: 'Mô tả Serum Bi Dao',
      ingredients: 'Thành phần Serum Bi Dao',
      usage: 'Cách dùng Serum Bi Dao',
      skinTypes: ['dau', 'hon-hop'],
    });
  });

  it('API admin vẫn trả đầy đủ trường (dùng cho form sửa)', async () => {
    // admin list dùng chung service: kiểm tra trực tiếp để không cần đăng nhập
    const { listProducts } = await import('../src/services/catalog/product.service.js');
    const { parseListQuery } = await import('../src/validators/catalog/catalog.validator.js');
    const r = await listProducts(parseListQuery({ brand: 'dior' }), { admin: true });
    expect(r.items[0].description).toBe('Mô tả Son Dior');
  });
});

describe('GET /api/products/:slug/related', () => {
  it('cùng danh mục, ưu tiên trùng loại da, rồi bán chạy; không có chính nó và sản phẩm ẩn', async () => {
    const res = await request(app).get('/api/products/serum-bi-dao/related');
    expect(res.status).toBe(200);
    // Serum Nghe trùng 1 loại da (hon-hop) đứng trước Serum Vitamin (0 trùng) dù bán ít hơn.
    // Thiếu thì bù bằng sản phẩm cùng thương hiệu (Toner Cocoon).
    expect(names(res)).toEqual(['Serum Nghe', 'Serum Vitamin', 'Toner Cocoon']);
    expect(res.body.items[0]).not.toHaveProperty('description');
    expect(res.body.items[0].brand).toMatchObject({ slug: 'cocoon' });
  });

  it('không lặp sản phẩm khi bù bằng cùng thương hiệu', async () => {
    const res = await request(app).get('/api/products/toner-cocoon/related');
    const list = names(res);
    expect(list).toEqual(['Toner Klairs', 'Serum Bi Dao', 'Serum Nghe']);
    expect(new Set(list).size).toBe(list.length);
  });

  it('vẫn chưa đủ thì bù bằng sản phẩm cùng loại da ở danh mục và thương hiệu khác', async () => {
    await mk('Son Duong Da Dau', { category: 'son', brand: 'dior', skin: ['dau'], sold: 10 });
    await mk('Son Khong Lien Quan', { category: 'son', brand: 'dior', skin: ['kho'], sold: 5000 });
    const res = await request(app).get('/api/products/serum-bi-dao/related');
    expect(names(res)).toEqual(['Serum Nghe', 'Serum Vitamin', 'Toner Cocoon', 'Son Duong Da Dau']);
  });

  it('sản phẩm không có loại da: không bù theo loại da', async () => {
    const res = await request(app).get('/api/products/son-dior/related');
    expect(names(res)).toEqual([]);
  });

  it('sản phẩm không tồn tại hoặc đang ẩn -> 404', async () => {
    expect((await request(app).get('/api/products/khong-co/related')).status).toBe(404);
    expect((await request(app).get('/api/products/serum-an/related')).status).toBe(404);
  });

  it('tối đa 8 sản phẩm', async () => {
    for (let i = 0; i < 12; i++) await mk(`Serum Them ${i}`, { category: 'serum', brand: 'dior' });
    const res = await request(app).get('/api/products/serum-bi-dao/related');
    expect(res.body.items).toHaveLength(8);
  });
});

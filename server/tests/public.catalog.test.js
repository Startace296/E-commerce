import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import Product from '../src/models/catalog/Product.js';
import { createBrandDoc, createCategoryDoc } from './helpers.js';

let toner;
let serum;
let klairs;
beforeEach(async () => {
  toner = await createCategoryDoc('Toner');
  serum = await createCategoryDoc('Serum');
  klairs = await createBrandDoc('Klairs');
  const mk = (name, category, price, isActive = true) =>
    Product.create({
      name,
      slug: name.toLowerCase().replace(/\s+/g, '-'),
      category: category._id,
      brand: klairs._id,
      isActive,
      variants: [{ name: '50ml', sku: `SKU-${name.replace(/\s+/g, '')}`, price }],
    });
  await mk('Toner A', toner, 300);
  await mk('Toner B', toner, 100);
  await mk('Serum C', serum, 200);
  await mk('Serum An', serum, 50, false);
});

describe('API công khai', () => {
  it('GET /api/categories, /api/brands: không cần đăng nhập, không có productCount', async () => {
    const cats = await request(app).get('/api/categories');
    expect(cats.status).toBe(200);
    expect(cats.body.categories.map((c) => c.slug)).toEqual(['serum', 'toner']);
    expect(cats.body.categories[0]).not.toHaveProperty('productCount');
    expect((await request(app).get('/api/brands')).body.brands).toHaveLength(1);
  });

  it('GET /api/products chỉ trả sản phẩm đang bán, lọc theo slug, sắp xếp giá', async () => {
    let res = await request(app).get('/api/products');
    expect(res.body.total).toBe(3);

    res = await request(app).get('/api/products?category=toner&sort=price-asc');
    expect(res.body.items.map((p) => p.name)).toEqual(['Toner B', 'Toner A']);

    res = await request(app).get('/api/products?brand=klairs&sort=price-desc&limit=1');
    expect(res.body.items[0].name).toBe('Toner A');
    expect(res.body.totalPages).toBe(3);

    // không lộ được sản phẩm ẩn bằng status=all
    res = await request(app).get('/api/products?status=all');
    expect(res.body.total).toBe(3);
  });

  it('slug danh mục không tồn tại -> danh sách rỗng', async () => {
    const res = await request(app).get('/api/products?category=khong-co');
    expect(res.body).toMatchObject({ items: [], total: 0 });
  });

  it('tìm kiếm có ký tự đặc biệt không làm lỗi regex', async () => {
    const res = await request(app).get('/api/products?q=' + encodeURIComponent('(.*'));
    expect(res.status).toBe(200);
  });

  it('GET /api/products/:slug: sản phẩm ẩn -> 404', async () => {
    const ok = await request(app).get('/api/products/serum-c');
    expect(ok.status).toBe(200);
    expect(ok.body.product.category).toMatchObject({ name: 'Serum', slug: 'serum' });
    expect((await request(app).get('/api/products/serum-an')).status).toBe(404);
  });
});

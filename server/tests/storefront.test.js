import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';

// Phần 1 kiểm tra notifyStorefront thật (fetch giả). Phần 2 kiểm tra controller gọi đúng tag:
// mock riêng hàm notifyStorefront, giữ nguyên TAGS và các hàm khác.
vi.mock('../src/services/catalog/storefront.service.js', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, notifyStorefront: vi.fn(actual.notifyStorefront) };
});

const { env } = await import('../src/config/env.js');
const storefront = await import('../src/services/catalog/storefront.service.js');
const { default: app } = await import('../src/app.js');
const { bearer, createAdmin, createBrandDoc, createCategoryDoc, productBody } = await import('./helpers.js');

const SECRET = 'test-revalidate-secret-0123456789';

describe('notifyStorefront', () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    Object.assign(env.storefront, { url: 'http://next.local', revalidateSecret: SECRET });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    Object.assign(env.storefront, { url: '', revalidateSecret: '' });
  });

  it('gửi POST /internal/revalidate kèm khóa bí mật và danh sách tag', async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 200 });
    const r = await storefront.notifyStorefront(['products']);

    expect(r).toEqual({ ok: true, status: 200 });
    const [url, opts] = fetchMock.mock.calls[0];
    expect(url).toBe('http://next.local/internal/revalidate');
    expect(opts).toMatchObject({ method: 'POST', headers: { 'x-revalidate-secret': SECRET } });
    expect(JSON.parse(opts.body)).toEqual({ tags: ['products'] });
    expect(opts.signal).toBeInstanceOf(AbortSignal); // có timeout
  });

  it('chưa cấu hình URL hoặc khóa -> bỏ qua, không gọi mạng', async () => {
    env.storefront.revalidateSecret = '';
    expect(await storefront.notifyStorefront(['products'])).toEqual({ ok: false, skipped: true });
    env.storefront.revalidateSecret = SECRET;
    env.storefront.url = '';
    expect(await storefront.notifyStorefront(['products'])).toEqual({ ok: false, skipped: true });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('trang khách lỗi / sập / quá thời gian -> không ném lỗi', async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 401 });
    expect(await storefront.notifyStorefront(['products'])).toEqual({ ok: false, status: 401 });

    fetchMock.mockRejectedValueOnce(new Error('connect ECONNREFUSED'));
    expect(await storefront.notifyStorefront(['products'])).toMatchObject({ ok: false, error: 'connect ECONNREFUSED' });

    fetchMock.mockRejectedValueOnce(Object.assign(new Error('timeout'), { name: 'TimeoutError' }));
    expect(await storefront.notifyStorefront(['products'])).toMatchObject({ ok: false });
  });
});

describe('Admin thay đổi dữ liệu -> báo trang khách xóa cache', () => {
  let auth;
  let category;
  let brand;
  beforeEach(async () => {
    auth = bearer((await createAdmin()).token);
    category = await createCategoryDoc('Serum');
    brand = await createBrandDoc('Klairs');
  });
  const calls = () => vi.mocked(storefront.notifyStorefront).mock.calls.map((c) => c[0]);

  it('sản phẩm: thêm, sửa, ẩn/hiện, xóa -> tag "products"', async () => {
    const created = await request(app).post('/api/admin/products').set(auth).send(productBody({ category: category._id, brand: brand._id }));
    expect(created.status).toBe(201);
    const id = created.body.product._id;
    await request(app).put(`/api/admin/products/${id}`).set(auth).send(productBody({ category: category._id, brand: brand._id, name: 'Đổi tên' }));
    await request(app).patch(`/api/admin/products/${id}/status`).set(auth).send({ isActive: false });
    await request(app).delete(`/api/admin/products/${id}`).set(auth);
    expect(calls()).toEqual([['products'], ['products'], ['products'], ['products']]);
  });

  it('danh mục / thương hiệu: xóa cả "products" (tên hiện trên thẻ sản phẩm)', async () => {
    const c = await request(app).post('/api/admin/categories').set(auth).send({ name: 'Toner' });
    await request(app).put(`/api/admin/categories/${c.body.category._id}`).set(auth).send({ name: 'Nước hoa hồng' });
    await request(app).delete(`/api/admin/categories/${c.body.category._id}`).set(auth);
    const b = await request(app).post('/api/admin/brands').set(auth).send({ name: 'Cocoon' });
    await request(app).put(`/api/admin/brands/${b.body.brand._id}`).set(auth).send({ name: 'Cocoon VN' });
    await request(app).delete(`/api/admin/brands/${b.body.brand._id}`).set(auth);
    expect(calls()).toEqual([
      ['categories', 'products'],
      ['categories', 'products'],
      ['categories', 'products'],
      ['brands', 'products'],
      ['brands', 'products'],
      ['brands', 'products'],
    ]);
  });

  it('thao tác lỗi (dữ liệu sai, 404, 409) -> không báo; đọc dữ liệu -> không báo', async () => {
    await request(app).post('/api/admin/products').set(auth).send({});
    await request(app).put('/api/admin/products/507f1f77bcf86cd799439011').set(auth).send(productBody({ category: category._id, brand: brand._id }));
    await request(app).post('/api/admin/categories').set(auth).send({ name: 'Serum' }); // trùng -> 409
    await request(app).get('/api/admin/products').set(auth);
    await request(app).get('/api/products');
    expect(storefront.notifyStorefront).not.toHaveBeenCalled();
  });

  it('trang khách không phản hồi: thao tác admin vẫn thành công', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('ECONNREFUSED')));
    Object.assign(env.storefront, { url: 'http://next.local', revalidateSecret: SECRET });
    try {
      const res = await request(app).post('/api/admin/products').set(auth).send(productBody({ category: category._id, brand: brand._id }));
      expect(res.status).toBe(201);
      expect(await vi.mocked(storefront.notifyStorefront).mock.results[0].value).toMatchObject({ ok: false });
    } finally {
      vi.unstubAllGlobals();
      Object.assign(env.storefront, { url: '', revalidateSecret: '' });
    }
  });
});

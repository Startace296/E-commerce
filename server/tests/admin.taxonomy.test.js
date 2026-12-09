import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';

vi.mock('../src/services/media/cloudinary.service.js', async (importOriginal) => ({
  ...(await importOriginal()),
  deleteImages: vi.fn(async () => {}),
}));

const { default: app } = await import('../src/app.js');
const { deleteImages } = await import('../src/services/media/cloudinary.service.js');
const { default: Category } = await import('../src/models/catalog/Category.js');
const { default: Brand } = await import('../src/models/catalog/Brand.js');
const { default: Product } = await import('../src/models/catalog/Product.js');
const { bearer, cloudImage, createAdmin, createBrandDoc, createCategoryDoc, createUser } = await import(
  './helpers.js'
);

let auth;
beforeEach(async () => {
  auth = bearer((await createAdmin()).token);
});

describe('Phân quyền /api/admin', () => {
  it('chưa đăng nhập -> 401, user thường -> 403 (mọi route admin)', async () => {
    const { token } = await createUser();
    for (const [method, path] of [
      ['get', '/api/admin/categories'],
      ['post', '/api/admin/brands'],
      ['delete', '/api/admin/products/507f1f77bcf86cd799439011'],
      ['post', '/api/admin/uploads/images'],
    ]) {
      expect((await request(app)[method](path)).status).toBe(401);
      expect((await request(app)[method](path).set(bearer(token))).status).toBe(403);
    }
  });
});

describe('Admin danh mục', () => {
  it('tạo -> slug sinh từ tên, trả 201', async () => {
    const res = await request(app)
      .post('/api/admin/categories')
      .set(auth)
      .send({ name: 'Kem Chống Nắng', description: 'Bảo vệ da', slug: 'bi-bo-qua' });
    expect(res.status).toBe(201);
    expect(res.body.category).toMatchObject({ name: 'Kem Chống Nắng', slug: 'kem-chong-nang' });
  });

  it('tên trùng (khác hoa thường/dấu) -> 409 gắn vào field name', async () => {
    await createCategoryDoc('Serum');
    const res = await request(app).post('/api/admin/categories').set(auth).send({ name: 'SERUM' });
    expect(res.status).toBe(409);
    expect(res.body.errors.name).toMatch(/đã tồn tại/);
  });

  it('validate lỗi -> 400', async () => {
    const res = await request(app).post('/api/admin/categories').set(auth).send({ name: '' });
    expect(res.status).toBe(400);
    expect(res.body.errors.name).toBeDefined();
  });

  it('danh sách admin kèm productCount', async () => {
    const cat = await createCategoryDoc('Toner');
    await createCategoryDoc('Serum');
    const brand = await createBrandDoc();
    await Product.create({
      name: 'P', slug: 'p', category: cat._id, brand: brand._id,
      variants: [{ name: 'a', sku: 'S1', price: 1 }],
    });
    const res = await request(app).get('/api/admin/categories').set(auth);
    expect(res.status).toBe(200);
    expect(res.body.categories.map((c) => [c.name, c.productCount])).toEqual([
      ['Serum', 0],
      ['Toner', 1],
    ]);
  });

  it('sửa: đổi tên -> slug đổi theo; giữ tên cũ không bị báo trùng với chính nó', async () => {
    const cat = await createCategoryDoc('Toner');
    let res = await request(app).put(`/api/admin/categories/${cat._id}`).set(auth).send({ name: 'Toner', description: 'mới' });
    expect(res.status).toBe(200);
    res = await request(app).put(`/api/admin/categories/${cat._id}`).set(auth).send({ name: 'Nước hoa hồng' });
    expect(res.body.category.slug).toBe('nuoc-hoa-hong');
  });

  it('sửa/xóa id không tồn tại hoặc sai định dạng -> 404', async () => {
    expect((await request(app).put('/api/admin/categories/abc').set(auth).send({ name: 'X' })).status).toBe(404);
    expect((await request(app).delete('/api/admin/categories/507f1f77bcf86cd799439011').set(auth)).status).toBe(404);
  });

  it('xóa danh mục trống -> 204; còn sản phẩm -> 409', async () => {
    const empty = await createCategoryDoc();
    expect((await request(app).delete(`/api/admin/categories/${empty._id}`).set(auth)).status).toBe(204);
    expect(await Category.findById(empty._id)).toBeNull();

    const used = await createCategoryDoc();
    const brand = await createBrandDoc();
    await Product.create({ name: 'P', slug: 'p', category: used._id, brand: brand._id, variants: [{ name: 'a', sku: 'S2', price: 1 }] });
    const res = await request(app).delete(`/api/admin/categories/${used._id}`).set(auth);
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/1 sản phẩm/);
  });
});

describe('Admin thương hiệu', () => {
  it('tạo có logo', async () => {
    const res = await request(app).post('/api/admin/brands').set(auth).send({ name: 'CeraVe', logo: cloudImage(1) });
    expect(res.status).toBe(201);
    expect(res.body.brand.logo).toEqual(cloudImage(1));
  });

  it('đổi logo -> xóa logo cũ trên Cloudinary', async () => {
    const brand = await createBrandDoc('Klairs', { logo: cloudImage(1) });
    const res = await request(app).put(`/api/admin/brands/${brand._id}`).set(auth).send({ name: 'Klairs', logo: cloudImage(2) });
    expect(res.status).toBe(200);
    expect(deleteImages).toHaveBeenCalledWith([cloudImage(1).publicId]);
  });

  it('logo cũ vẫn được thương hiệu khác dùng -> không xóa', async () => {
    await createBrandDoc('Khác', { logo: cloudImage(1) });
    const brand = await createBrandDoc('Klairs', { logo: cloudImage(1) });
    await request(app).put(`/api/admin/brands/${brand._id}`).set(auth).send({ name: 'Klairs', logo: null });
    expect(deleteImages).toHaveBeenCalledWith([]);
  });

  it('xóa thương hiệu -> xóa logo; còn sản phẩm -> 409', async () => {
    const brand = await createBrandDoc('Dior', { logo: cloudImage(3) });
    expect((await request(app).delete(`/api/admin/brands/${brand._id}`).set(auth)).status).toBe(204);
    expect(deleteImages).toHaveBeenCalledWith([cloudImage(3).publicId]);
    expect(await Brand.countDocuments()).toBe(0);

    const used = await createBrandDoc();
    const cat = await createCategoryDoc();
    await Product.create({ name: 'P', slug: 'p', category: cat._id, brand: used._id, variants: [{ name: 'a', sku: 'S3', price: 1 }] });
    expect((await request(app).delete(`/api/admin/brands/${used._id}`).set(auth)).status).toBe(409);
  });
});

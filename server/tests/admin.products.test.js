import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';

// Không gọi Cloudinary thật: giả lập upload trả publicId theo thứ tự
vi.mock('../src/services/media/cloudinary.service.js', async (importOriginal) => {
  const actual = await importOriginal();
  let n = 0;
  return {
    ...actual,
    isCloudinaryEnabled: vi.fn(() => true),
    uploadImage: vi.fn(async () => {
      n += 1;
      return {
        url: `https://res.cloudinary.com/demo/image/upload/v1/cosmetics-shop/up${n}.jpg`,
        publicId: `cosmetics-shop/up${n}`,
      };
    }),
    deleteImages: vi.fn(async () => {}),
  };
});

const { default: app } = await import('../src/app.js');
const { deleteImages } = await import('../src/services/media/cloudinary.service.js');
const { default: Product } = await import('../src/models/catalog/Product.js');
const { bearer, cloudImage, createAdmin, createBrandDoc, createCategoryDoc, productBody } = await import(
  './helpers.js'
);

// Ảnh PNG 1x1 hợp lệ
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64'
);

let auth;
let category;
let brand;
beforeEach(async () => {
  auth = bearer((await createAdmin()).token);
  category = await createCategoryDoc('Serum');
  brand = await createBrandDoc('Klairs');
});

const post = (body) => request(app).post('/api/admin/products').set(auth).send(body);

describe('Tiêu chí hoàn thành giai đoạn 2', () => {
  it('admin upload 3 ảnh rồi tạo sản phẩm có 2 dung tích -> lưu đúng vào DB', async () => {
    // 1. Upload 3 ảnh (như form làm: mỗi ảnh 1 request)
    const images = [];
    for (let i = 0; i < 3; i++) {
      const up = await request(app)
        .post('/api/admin/uploads/images')
        .set(auth)
        .attach('image', PNG, { filename: `anh${i}.png`, contentType: 'image/png' });
      expect(up.status).toBe(201);
      images.push(up.body.image);
    }

    // 2. Tạo sản phẩm với 2 dung tích
    const res = await post(
      productBody({
        category: category._id,
        brand: brand._id,
        name: 'Serum Vitamin C Klairs',
        images,
        variants: [
          { name: '35ml', price: 365000, compareAtPrice: 420000, stock: 20 },
          { name: '70ml', price: 620000, stock: 8 },
        ],
      })
    );
    expect(res.status).toBe(201);

    // 3. Đọc lại thẳng từ DB
    const saved = await Product.findById(res.body.product._id).lean();
    expect(saved.slug).toBe('serum-vitamin-c-klairs');
    expect(String(saved.category)).toBe(String(category._id));
    expect(String(saved.brand)).toBe(String(brand._id));
    expect(saved.images).toEqual(images);
    expect(saved.images).toHaveLength(3);
    expect(saved.variants).toHaveLength(2);
    expect(saved.variants.map(({ name, sku, price, compareAtPrice, stock }) => ({ name, sku, price, compareAtPrice, stock }))).toEqual([
      { name: '35ml', sku: 'SERUM-VITAMIN-C-KLAIRS-35ML', price: 365000, compareAtPrice: 420000, stock: 20 },
      { name: '70ml', sku: 'SERUM-VITAMIN-C-KLAIRS-70ML', price: 620000, compareAtPrice: null, stock: 8 },
    ]);
    expect(saved).toMatchObject({ minPrice: 365000, maxPrice: 620000, totalStock: 28, isActive: true });
  });
});

describe('POST /api/admin/products', () => {
  it('lưu loại da, thành phần, cách dùng; client không tự đặt được soldCount', async () => {
    const res = await post(
      productBody({
        category: category._id,
        brand: brand._id,
        skinTypes: ['dau', 'hon-hop'],
        ingredients: 'Aqua, Niacinamide',
        usage: 'Thoa 2-3 giọt\nsáng và tối',
        soldCount: 99999,
      })
    );
    expect(res.status).toBe(201);
    const saved = await Product.findById(res.body.product._id).lean();
    expect(saved).toMatchObject({
      skinTypes: ['dau', 'hon-hop'],
      ingredients: 'Aqua, Niacinamide',
      usage: 'Thoa 2-3 giọt\nsáng và tối',
      soldCount: 0,
    });
  });

  it('loại da không hợp lệ -> 400 errors.skinTypes', async () => {
    const res = await post(productBody({ category: category._id, brand: brand._id, skinTypes: ['da-xanh'] }));
    expect(res.status).toBe(400);
    expect(res.body.errors).toHaveProperty('skinTypes');
  });

  it('danh mục / thương hiệu không tồn tại -> 400 theo field', async () => {
    const res = await post(productBody({ category: '507f1f77bcf86cd799439011', brand: '507f1f77bcf86cd799439012' }));
    expect(res.status).toBe(400);
    expect(res.body.errors).toMatchObject({ category: expect.any(String), brand: expect.any(String) });
  });

  it('tên trùng -> slug tự thêm hậu tố', async () => {
    const a = await post(productBody({ category: category._id, brand: brand._id }));
    const b = await post(productBody({ category: category._id, brand: brand._id }));
    expect(a.body.product.slug).toBe('serum-vitamin-c');
    expect(b.body.product.slug).toBe('serum-vitamin-c-2');
    // SKU tự sinh cũng không trùng
    expect(b.body.product.variants[0].sku).not.toBe(a.body.product.variants[0].sku);
  });

  it('slug tự nhập bị trùng -> 409 errors.slug', async () => {
    await post(productBody({ category: category._id, brand: brand._id, slug: 'abc' }));
    const res = await post(productBody({ category: category._id, brand: brand._id, name: 'Khác', slug: 'abc' }));
    expect(res.status).toBe(409);
    expect(res.body.errors.slug).toBeDefined();
  });

  it('SKU tự nhập trùng sản phẩm khác -> 409 chỉ đúng biến thể', async () => {
    await post(productBody({ category: category._id, brand: brand._id, variants: [{ name: '30ml', sku: 'KL-30', price: 1 }] }));
    const res = await post(
      productBody({
        category: category._id,
        brand: brand._id,
        name: 'Khác',
        variants: [{ name: '10ml', price: 1 }, { name: '30ml', sku: 'kl-30', price: 1 }],
      })
    );
    expect(res.status).toBe(409);
    expect(res.body.errors).toEqual({ 'variants.1.sku': expect.any(String) });
  });

  it('lỗi biến thể trả về theo key variants.i.field', async () => {
    const res = await post(productBody({ category: category._id, brand: brand._id, variants: [{ name: '', price: -5 }] }));
    expect(res.status).toBe(400);
    expect(res.body.errors).toHaveProperty(['variants.0.name']);
    expect(res.body.errors).toHaveProperty(['variants.0.price']);
  });
});

describe('PUT /api/admin/products/:id', () => {
  async function createOne(extra = {}) {
    const res = await post(
      productBody({
        category: category._id,
        brand: brand._id,
        images: [cloudImage(1), cloudImage(2), cloudImage(3)],
        variants: [{ name: '30ml', price: 100, stock: 1 }, { name: '60ml', price: 200, stock: 2 }],
        ...extra,
      })
    );
    return res.body.product;
  }

  it('giai đoạn 4: form cũ (updatedAt khác) không được ghi đè tồn kho vừa bị đơn hàng trừ -> 409', async () => {
    const p = await createOne();
    const put = (updatedAt) =>
      request(app)
        .put(`/api/admin/products/${p._id}`)
        .set(auth)
        .send(
          productBody({
            category: category._id,
            brand: brand._id,
            variants: p.variants.map(({ _id, name, price }) => ({ _id, name, price, stock: 50 })),
            updatedAt,
          })
        );

    // Mô phỏng đơn hàng trừ kho sau khi admin đã mở form (cùng kiểu lệnh với order.service)
    await new Promise((r) => setTimeout(r, 5));
    await Product.updateOne(
      { _id: p._id, 'variants._id': p.variants[1]._id },
      { $inc: { 'variants.$.stock': -1, totalStock: -1, soldCount: 1 } }
    );

    const stale = await put(p.updatedAt);
    expect(stale.status).toBe(409);
    expect(stale.body.message).toMatch(/tải lại/);
    expect((await Product.findById(p._id)).variants[1].stock).toBe(1); // không bị ghi đè thành 50

    // Tải lại (updatedAt mới) thì lưu được; không gửi updatedAt (API cũ) vẫn lưu được
    const fresh = await Product.findById(p._id);
    expect((await put(fresh.updatedAt.toISOString())).status).toBe(200);
    expect((await put(undefined)).status).toBe(200);
    expect((await put('không-phải-ngày')).status).toBe(400);
  });

  it('giữ _id biến thể cũ, thêm biến thể mới, xóa biến thể bị bỏ', async () => {
    const p = await createOne();
    const [v30] = p.variants;
    const res = await request(app)
      .put(`/api/admin/products/${p._id}`)
      .set(auth)
      .send({
        ...productBody({ category: category._id, brand: brand._id, images: p.images }),
        variants: [{ ...v30, price: 150 }, { name: '100ml', price: 300 }],
      });
    expect(res.status).toBe(200);
    const saved = await Product.findById(p._id);
    expect(saved.variants.map((v) => v.name)).toEqual(['30ml', '100ml']);
    expect(String(saved.variants[0]._id)).toBe(v30._id);
    expect(saved.variants[0].price).toBe(150);
    expect(saved.minPrice).toBe(150);
  });

  it('_id biến thể của sản phẩm khác bị bỏ qua (coi là biến thể mới)', async () => {
    const a = await createOne();
    const b = await createOne({ name: 'B' });
    const res = await request(app)
      .put(`/api/admin/products/${b._id}`)
      .set(auth)
      .send({ ...productBody({ category: category._id, brand: brand._id, name: 'B' }), variants: [{ _id: a.variants[0]._id, name: 'x', price: 1 }] });
    expect(res.status).toBe(200);
    expect(res.body.product.variants[0]._id).not.toBe(a.variants[0]._id);
  });

  it('bỏ ảnh khỏi sản phẩm -> xóa ảnh đó trên Cloudinary sau khi lưu', async () => {
    const p = await createOne();
    vi.mocked(deleteImages).mockClear();
    const res = await request(app)
      .put(`/api/admin/products/${p._id}`)
      .set(auth)
      .send({ ...productBody({ category: category._id, brand: brand._id }), images: [cloudImage(3), cloudImage(1)], variants: p.variants });
    expect(res.status).toBe(200);
    expect(res.body.product.images).toEqual([cloudImage(3), cloudImage(1)]); // giữ thứ tự mới
    expect(deleteImages).toHaveBeenCalledWith([cloudImage(2).publicId]);
  });

  it('không nhập slug -> giữ slug cũ dù đổi tên', async () => {
    const p = await createOne();
    const res = await request(app)
      .put(`/api/admin/products/${p._id}`)
      .set(auth)
      .send({ ...productBody({ category: category._id, brand: brand._id }), name: 'Tên mới', variants: p.variants });
    expect(res.body.product).toMatchObject({ name: 'Tên mới', slug: p.slug });
  });

  it('id không tồn tại -> 404', async () => {
    const res = await request(app)
      .put('/api/admin/products/507f1f77bcf86cd799439011')
      .set(auth)
      .send(productBody({ category: category._id, brand: brand._id }));
    expect(res.status).toBe(404);
  });
});

describe('Ẩn / xóa / danh sách admin', () => {
  it('PATCH status ẩn sản phẩm', async () => {
    const { body } = await post(productBody({ category: category._id, brand: brand._id }));
    const res = await request(app).patch(`/api/admin/products/${body.product._id}/status`).set(auth).send({ isActive: false });
    expect(res.status).toBe(200);
    expect(res.body.product.isActive).toBe(false);
  });

  it('DELETE xóa sản phẩm và ảnh không còn ai dùng', async () => {
    const shared = cloudImage(9);
    const { body } = await post(productBody({ category: category._id, brand: brand._id, images: [cloudImage(1), shared] }));
    await post(productBody({ category: category._id, brand: brand._id, name: 'B', images: [shared] }));
    vi.mocked(deleteImages).mockClear();

    const res = await request(app).delete(`/api/admin/products/${body.product._id}`).set(auth);
    expect(res.status).toBe(204);
    expect(await Product.findById(body.product._id)).toBeNull();
    expect(deleteImages).toHaveBeenCalledWith([cloudImage(1).publicId]);
  });

  it('GET danh sách: phân trang, lọc trạng thái, tìm không dấu, populate tên', async () => {
    for (const name of ['Kem chống nắng A', 'Kem chống nắng B', 'Serum C']) {
      await post(productBody({ category: category._id, brand: brand._id, name }));
    }
    const serum = await Product.findOne({ name: 'Serum C' });
    serum.isActive = false;
    await serum.save();

    let res = await request(app).get('/api/admin/products?limit=2&page=1&sort=name-asc').set(auth);
    expect(res.body).toMatchObject({ total: 3, totalPages: 2, page: 1, limit: 2 });
    expect(res.body.items[0].brand).toMatchObject({ name: 'Klairs', slug: 'klairs' });

    res = await request(app).get('/api/admin/products?status=inactive').set(auth);
    expect(res.body.items.map((p) => p.name)).toEqual(['Serum C']);

    res = await request(app).get('/api/admin/products?q=chong nang').set(auth);
    expect(res.body.total).toBe(2);

    res = await request(app).get(`/api/admin/products?category=${category._id}`).set(auth);
    expect(res.body.total).toBe(3);
  });

  it('GET 1 sản phẩm theo id (kể cả đang ẩn)', async () => {
    const { body } = await post(productBody({ category: category._id, brand: brand._id, isActive: false }));
    const res = await request(app).get(`/api/admin/products/${body.product._id}`).set(auth);
    expect(res.status).toBe(200);
    expect(res.body.product.category).toBe(String(category._id));
    expect((await request(app).get('/api/admin/products/khong-phai-id').set(auth)).status).toBe(404);
  });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';

vi.mock('../src/services/media/cloudinary.service.js', async (importOriginal) => ({
  ...(await importOriginal()),
  isCloudinaryEnabled: vi.fn(() => true),
  uploadImage: vi.fn(async () => ({
    url: 'https://res.cloudinary.com/demo/image/upload/v1/cosmetics-shop/a.jpg',
    publicId: 'cosmetics-shop/a',
  })),
  deleteImages: vi.fn(async () => {}),
}));

const { default: app } = await import('../src/app.js');
const cloud = await import('../src/services/media/cloudinary.service.js');
const { default: Product } = await import('../src/models/catalog/Product.js');
const { bearer, cloudImage, createAdmin } = await import('./helpers.js');
const { MAX_IMAGE_SIZE } = await import('../src/middlewares/upload.middleware.js');

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64'
);
const URL_ = '/api/admin/uploads/images';

let auth;
beforeEach(async () => {
  auth = bearer((await createAdmin()).token);
  vi.mocked(cloud.isCloudinaryEnabled).mockReturnValue(true);
});

describe('POST /api/admin/uploads/images', () => {
  it('upload ảnh -> 201 { image: { url, publicId } }, gửi buffer cho Cloudinary', async () => {
    const res = await request(app).post(URL_).set(auth).attach('image', PNG, { filename: 'a.png', contentType: 'image/png' });
    expect(res.status).toBe(201);
    expect(res.body.image.publicId).toBe('cosmetics-shop/a');
    expect(cloud.uploadImage).toHaveBeenCalledWith(expect.any(Buffer));
    expect(vi.mocked(cloud.uploadImage).mock.calls[0][0].equals(PNG)).toBe(true);
  });

  it('chưa cấu hình Cloudinary -> 503', async () => {
    vi.mocked(cloud.isCloudinaryEnabled).mockReturnValue(false);
    const res = await request(app).post(URL_).set(auth).attach('image', PNG, { filename: 'a.png', contentType: 'image/png' });
    expect(res.status).toBe(503);
    expect(res.body.message).toMatch(/Cloudinary/);
  });

  it('không có file -> 400', async () => {
    const res = await request(app).post(URL_).set(auth);
    expect(res.status).toBe(400);
  });

  it('sai loại file -> 400', async () => {
    const res = await request(app).post(URL_).set(auth).attach('image', Buffer.from('hi'), { filename: 'a.txt', contentType: 'text/plain' });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/JPG, PNG/);
    expect(cloud.uploadImage).not.toHaveBeenCalled();
  });

  it('quá 5MB -> 413', async () => {
    const big = Buffer.alloc(MAX_IMAGE_SIZE + 1);
    const res = await request(app).post(URL_).set(auth).attach('image', big, { filename: 'a.png', contentType: 'image/png' });
    expect(res.status).toBe(413);
  });

  it('sai tên field / nhiều file -> 400', async () => {
    const res = await request(app)
      .post(URL_)
      .set(auth)
      .attach('image', PNG, { filename: 'a.png', contentType: 'image/png' })
      .attach('image', PNG, { filename: 'b.png', contentType: 'image/png' });
    expect(res.status).toBe(400);
  });

  it('Cloudinary từ chối file -> 400; lỗi khác -> 502', async () => {
    vi.mocked(cloud.uploadImage).mockRejectedValueOnce(Object.assign(new Error('Invalid image'), { http_code: 400 }));
    let res = await request(app).post(URL_).set(auth).attach('image', PNG, { filename: 'a.png', contentType: 'image/png' });
    expect(res.status).toBe(400);

    vi.mocked(cloud.uploadImage).mockRejectedValueOnce(new Error('timeout'));
    res = await request(app).post(URL_).set(auth).attach('image', PNG, { filename: 'a.png', contentType: 'image/png' });
    expect(res.status).toBe(502);
  });
});

describe('DELETE /api/admin/uploads/images', () => {
  it('xóa ảnh chưa gắn vào đâu', async () => {
    const res = await request(app).delete(URL_).set(auth).send({ publicId: 'cosmetics-shop/x' });
    expect(res.status).toBe(204);
    expect(cloud.deleteImages).toHaveBeenCalledWith(['cosmetics-shop/x']);
  });

  it('ảnh đang được sản phẩm dùng -> không xóa', async () => {
    const mongoose = (await import('mongoose')).default;
    await Product.create({
      name: 'P', slug: 'p', category: new mongoose.Types.ObjectId(), brand: new mongoose.Types.ObjectId(),
      images: [cloudImage(1)], variants: [{ name: 'a', sku: 'U1', price: 1 }],
    });
    await request(app).delete(URL_).set(auth).send({ publicId: cloudImage(1).publicId });
    expect(cloud.deleteImages).toHaveBeenCalledWith([]);
  });

  it('publicId ngoài thư mục shop -> 400', async () => {
    const res = await request(app).delete(URL_).set(auth).send({ publicId: 'samples/khac' });
    expect(res.status).toBe(400);
    expect(cloud.deleteImages).not.toHaveBeenCalled();
  });
});

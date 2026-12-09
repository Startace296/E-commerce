import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';

vi.mock('../src/services/media/cloudinary.service.js', async (importOriginal) => ({
  ...(await importOriginal()),
  isCloudinaryEnabled: vi.fn(() => true),
  listImages: vi.fn(async () => []),
  deleteImages: vi.fn(async (ids) => ({ deleted: ids, failed: [] })),
}));

const { default: app } = await import('../src/app.js');
const cloud = await import('../src/services/media/cloudinary.service.js');
const { SAFETY_MIN_COUNT } = await import('../src/services/media/imageCleanup.service.js');
const { MAX_CLEANUP_IDS, validateOrphanCleanup } = await import('../src/validators/catalog/catalog.validator.js');
const { FOLDER, bearer, cloudImage, createAdmin, createBrandDoc, createUser } = await import('./helpers.js');

const PREVIEW = '/api/admin/maintenance/orphan-images';
const CLEANUP = '/api/admin/maintenance/orphan-images/cleanup';
const old = new Date(Date.now() - 48 * 3600 * 1000);
const file = (n, createdAt = old) => ({
  publicId: `${FOLDER}/img${n}`,
  url: `https://res.cloudinary.com/demo/image/upload/v1/${FOLDER}/img${n}.jpg`,
  bytes: 500,
  createdAt,
});

let auth;
beforeEach(async () => {
  auth = bearer((await createAdmin()).token);
  vi.mocked(cloud.isCloudinaryEnabled).mockReturnValue(true);
  vi.mocked(cloud.listImages).mockResolvedValue([]);
});

describe('Phân quyền', () => {
  it.each([
    ['get', PREVIEW],
    ['post', CLEANUP],
  ])('%s %s: chưa đăng nhập 401, user thường 403', async (method, url) => {
    expect((await request(app)[method](url)).status).toBe(401);
    const user = bearer((await createUser()).token);
    expect((await request(app)[method](url).set(user)).status).toBe(403);
    expect(cloud.listImages).not.toHaveBeenCalled();
  });
});

describe('GET /api/admin/maintenance/orphan-images (xem trước)', () => {
  it('trả danh sách ảnh mồ côi kèm url, tổng dung lượng; không xóa gì', async () => {
    await createBrandDoc('Có logo', { logo: cloudImage(1) });
    vi.mocked(cloud.listImages).mockResolvedValue([file(1), file(2), file(3), file(4, new Date())]);

    const res = await request(app).get(PREVIEW).set(auth);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ scanned: 4, tooNew: 1, minAgeHours: 24, totalBytes: 1000, safetyTripped: false });
    expect(res.body.orphans).toEqual([
      { ...file(2), createdAt: old.toISOString() },
      { ...file(3), createdAt: old.toISOString() },
    ]);
    expect(cloud.deleteImages).not.toHaveBeenCalled();
  });

  it('báo safetyTripped khi định xóa quá nửa thư mục', async () => {
    vi.mocked(cloud.listImages).mockResolvedValue(Array.from({ length: SAFETY_MIN_COUNT + 1 }, (_, i) => file(i)));
    const res = await request(app).get(PREVIEW).set(auth);
    expect(res.body.safetyTripped).toBe(true);
  });

  it('chưa cấu hình Cloudinary -> 503', async () => {
    vi.mocked(cloud.isCloudinaryEnabled).mockReturnValue(false);
    const res = await request(app).get(PREVIEW).set(auth);
    expect(res.status).toBe(503);
    expect(res.body.message).toMatch(/Cloudinary/);
  });

  it('Cloudinary lỗi -> 500, không lộ chi tiết', async () => {
    vi.mocked(cloud.listImages).mockRejectedValue(new Error('boom'));
    const res = await request(app).get(PREVIEW).set(auth);
    expect(res.status).toBe(500);
  });
});

describe('POST /api/admin/maintenance/orphan-images/cleanup', () => {
  it('xóa đúng ảnh được chọn, kiểm tra lại trước khi xóa', async () => {
    await createBrandDoc('Vừa dùng', { logo: cloudImage(2) }); // img2 đã được dùng sau lúc xem trước
    vi.mocked(cloud.listImages).mockResolvedValue([file(1), file(2), file(3)]);

    const res = await request(app)
      .post(CLEANUP)
      .set(auth)
      .send({ publicIds: [`${FOLDER}/img1`, `${FOLDER}/img2`] });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ deleted: [`${FOLDER}/img1`], failed: [], skipped: [`${FOLDER}/img2`] });
    expect(cloud.deleteImages).toHaveBeenCalledWith([`${FOLDER}/img1`]); // img3 không được chọn
  });

  it('chạm ngưỡng an toàn -> 409; force: true thì xóa', async () => {
    const files = Array.from({ length: SAFETY_MIN_COUNT + 1 }, (_, i) => file(i));
    vi.mocked(cloud.listImages).mockResolvedValue(files);
    const publicIds = files.map((f) => f.publicId);

    const blocked = await request(app).post(CLEANUP).set(auth).send({ publicIds });
    expect(blocked.status).toBe(409);
    expect(blocked.body.message).toMatch(/quá nửa thư mục/);
    expect(cloud.deleteImages).not.toHaveBeenCalled();

    const forced = await request(app).post(CLEANUP).set(auth).send({ publicIds, force: true });
    expect(forced.status).toBe(200);
    expect(forced.body.deleted).toHaveLength(files.length);
  });

  it.each([
    [{}, 'publicIds'],
    [{ publicIds: [] }, 'publicIds'],
    [{ publicIds: 'cosmetics-shop/a' }, 'publicIds'],
    [{ publicIds: ['other/x'] }, 'publicIds'],
    [{ publicIds: [`${FOLDER}/a`], force: 'true' }, 'force'],
  ])('dữ liệu sai %j -> 400', async (body, field) => {
    const res = await request(app).post(CLEANUP).set(auth).send(body);
    expect(res.status).toBe(400);
    expect(res.body.errors).toHaveProperty(field);
    expect(cloud.listImages).not.toHaveBeenCalled();
  });

  it('validator: bỏ trùng, giới hạn số lượng', () => {
    expect(validateOrphanCleanup({ publicIds: [`${FOLDER}/a`, `${FOLDER}/a`] }).data).toEqual({
      publicIds: [`${FOLDER}/a`],
      force: false,
    });
    const many = Array.from({ length: MAX_CLEANUP_IDS + 1 }, (_, i) => `${FOLDER}/${i}`);
    expect(validateOrphanCleanup({ publicIds: many }).errors.publicIds).toMatch(/Tối đa/);
  });
});

describe('Ảnh đánh giá sản phẩm', () => {
  it('ảnh đang gắn với đánh giá (kể cả đánh giá bị ẩn) không bị coi là ảnh mồ côi', async () => {
    const { default: Review } = await import('../src/models/catalog/Review.js');
    const mongoose = (await import('mongoose')).default;
    const id = () => new mongoose.Types.ObjectId();
    await Review.create({ product: id(), user: id(), order: id(), rating: 5, images: [file(1)], isHidden: true });
    vi.mocked(cloud.listImages).mockResolvedValue([file(1), file(2)]);

    const res = await request(app).get(PREVIEW).set(auth);
    expect(res.body.orphans.map((o) => o.publicId)).toEqual([file(2).publicId]);
  });
});

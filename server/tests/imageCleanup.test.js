import { beforeEach, describe, expect, it, vi } from 'vitest';

// Không gọi Cloudinary thật: danh sách ảnh trên "Cloudinary" do từng test đặt
vi.mock('../src/services/media/cloudinary.service.js', async (importOriginal) => ({
  ...(await importOriginal()),
  isCloudinaryEnabled: vi.fn(() => true),
  listImages: vi.fn(async () => []),
  deleteImages: vi.fn(async (ids) => ({ deleted: ids, failed: [] })),
}));

const cloud = await import('../src/services/media/cloudinary.service.js');
const { cleanupOrphanImages, SAFETY_MIN_COUNT } = await import('../src/services/media/imageCleanup.service.js');
const { startImageCleanupJob, formatCleanupResult } = await import('../src/jobs/imageCleanup.job.js');
const { parseHours } = await import('../src/config/env.js');
const { default: Product } = await import('../src/models/catalog/Product.js');
const { FOLDER, cloudImage, createBrandDoc, createCategoryDoc } = await import('./helpers.js');

const NOW = new Date('2026-11-25T12:00:00Z');
const hoursAgo = (h) => new Date(NOW.getTime() - h * 3600 * 1000);
const cloudFile = (n, ageHours = 48) => ({
  publicId: `${FOLDER}/img${n}`,
  url: `https://res.cloudinary.com/demo/image/upload/v1/${FOLDER}/img${n}.jpg`,
  bytes: 1000,
  createdAt: hoursAgo(ageHours),
});
const ids = (r) => r.orphans.map((img) => img.publicId);

async function createProductWith(images, extra = {}) {
  const [category, brand] = await Promise.all([createCategoryDoc(), createBrandDoc()]);
  const name = `SP ${Math.random().toString(36).slice(2, 7)}`;
  return Product.create({
    name,
    slug: name.toLowerCase().replace(/\s+/g, '-'),
    category: category._id,
    brand: brand._id,
    images,
    variants: [{ name: '30ml', sku: name.toUpperCase().replace(/\s+/g, '-'), price: 100000 }],
    ...extra,
  });
}

beforeEach(() => {
  vi.mocked(cloud.isCloudinaryEnabled).mockReturnValue(true);
  vi.mocked(cloud.listImages).mockResolvedValue([]);
});

describe('cleanupOrphanImages', () => {
  it('chỉ xóa ảnh không ai dùng và đã upload quá minAgeHours', async () => {
    await createProductWith([cloudImage(1), cloudImage(2)]);
    await createProductWith([cloudImage(3)], { isActive: false }); // sản phẩm ẩn vẫn đang dùng ảnh
    await createBrandDoc('Logo Brand', { logo: cloudImage(4) });
    vi.mocked(cloud.listImages).mockResolvedValue([
      cloudFile(1), cloudFile(2), cloudFile(3), cloudFile(4),
      cloudFile(5), // mồ côi, cũ -> xóa
      cloudFile(6, 30), // mồ côi, cũ -> xóa
      cloudFile(7, 2), // mồ côi nhưng mới upload (form đang mở?) -> giữ
    ]);

    const r = await cleanupOrphanImages({ minAgeHours: 24, now: NOW });

    expect(cloud.deleteImages).toHaveBeenCalledTimes(1);
    expect(cloud.deleteImages).toHaveBeenCalledWith([`${FOLDER}/img5`, `${FOLDER}/img6`]);
    expect(ids(r)).toEqual([`${FOLDER}/img5`, `${FOLDER}/img6`]);
    expect(r.orphans[0]).toEqual(cloudFile(5)); // kèm url, bytes để trang admin hiện ảnh
    expect(r).toMatchObject({
      scanned: 7,
      tooNew: 1,
      totalBytes: 2000,
      safetyTripped: false,
      deleted: [`${FOLDER}/img5`, `${FOLDER}/img6`],
      failed: [],
      dryRun: false,
    });
  });

  it('ảnh đúng bằng ngưỡng tuổi thì xóa, trẻ hơn 1 giây thì giữ', async () => {
    vi.mocked(cloud.listImages).mockResolvedValue([
      { publicId: `${FOLDER}/a`, createdAt: hoursAgo(24) },
      { publicId: `${FOLDER}/b`, createdAt: new Date(hoursAgo(24).getTime() + 1000) },
    ]);
    const r = await cleanupOrphanImages({ minAgeHours: 24, now: NOW });
    expect(ids(r)).toEqual([`${FOLDER}/a`]);
    expect(r.tooNew).toBe(1);
  });

  it('createdAt không đọc được -> không xóa', async () => {
    vi.mocked(cloud.listImages).mockResolvedValue([{ publicId: `${FOLDER}/x`, createdAt: new Date('lỗi') }]);
    const r = await cleanupOrphanImages({ now: NOW });
    expect(ids(r)).toEqual([]);
    expect(cloud.deleteImages).not.toHaveBeenCalled();
  });

  it('dryRun: liệt kê nhưng không xóa', async () => {
    vi.mocked(cloud.listImages).mockResolvedValue([cloudFile(1), cloudFile(2)]);
    const r = await cleanupOrphanImages({ dryRun: true, now: NOW });
    expect(r.orphans).toHaveLength(2);
    expect(r.deleted).toEqual([]);
    expect(cloud.deleteImages).not.toHaveBeenCalled();
  });

  it('không có ảnh mồ côi -> không gọi xóa', async () => {
    await createProductWith([cloudImage(1)]);
    vi.mocked(cloud.listImages).mockResolvedValue([cloudFile(1)]);
    const r = await cleanupOrphanImages({ now: NOW });
    expect(ids(r)).toEqual([]);
    expect(cloud.deleteImages).not.toHaveBeenCalled();
  });

  it('báo lại ảnh xóa lỗi', async () => {
    vi.mocked(cloud.listImages).mockResolvedValue([cloudFile(1), cloudFile(2)]);
    vi.mocked(cloud.deleteImages).mockResolvedValueOnce({ deleted: [`${FOLDER}/img1`], failed: [`${FOLDER}/img2`] });
    const r = await cleanupOrphanImages({ now: NOW });
    expect(r.deleted).toEqual([`${FOLDER}/img1`]);
    expect(r.failed).toEqual([`${FOLDER}/img2`]);
  });

  it('ảnh được lưu vào sản phẩm trong lúc đang liệt kê Cloudinary -> không bị xóa', async () => {
    // Liệt kê Cloudinary trước, đọc DB sau: sản phẩm lưu xen giữa vẫn được tính là đang dùng
    vi.mocked(cloud.listImages).mockImplementation(async () => {
      await createProductWith([cloudImage(1)]);
      return [cloudFile(1)];
    });
    const r = await cleanupOrphanImages({ now: NOW });
    expect(ids(r)).toEqual([]);
    expect(cloud.deleteImages).not.toHaveBeenCalled();
  });

  it('ngưỡng an toàn: định xóa quá nửa thư mục -> 409, không xóa gì (vd. trỏ nhầm DB trống)', async () => {
    const files = Array.from({ length: SAFETY_MIN_COUNT + 1 }, (_, i) => cloudFile(i + 1));
    vi.mocked(cloud.listImages).mockResolvedValue(files);
    await expect(cleanupOrphanImages({ now: NOW })).rejects.toMatchObject({ statusCode: 409 });
    expect(cloud.deleteImages).not.toHaveBeenCalled();

    // force: bỏ qua ngưỡng
    const r = await cleanupOrphanImages({ now: NOW, force: true });
    expect(r.deleted).toHaveLength(files.length);
  });

  it('ít ảnh mồ côi (<= SAFETY_MIN_COUNT) thì không bị ngưỡng chặn dù chiếm hết thư mục', async () => {
    const files = Array.from({ length: SAFETY_MIN_COUNT }, (_, i) => cloudFile(i + 1));
    vi.mocked(cloud.listImages).mockResolvedValue(files);
    const r = await cleanupOrphanImages({ now: NOW });
    expect(r.deleted).toHaveLength(SAFETY_MIN_COUNT);
  });

  it('dryRun không bị ngưỡng an toàn chặn (chỉ để xem)', async () => {
    const files = Array.from({ length: SAFETY_MIN_COUNT + 5 }, (_, i) => cloudFile(i + 1));
    vi.mocked(cloud.listImages).mockResolvedValue(files);
    const r = await cleanupOrphanImages({ now: NOW, dryRun: true });
    expect(r.orphans).toHaveLength(files.length);
  });

  it('only: chỉ xóa ảnh được chọn mà vẫn còn mồ côi; ảnh khác trả về trong skipped', async () => {
    await createProductWith([cloudImage(2)]); // img2 vừa được gắn vào sản phẩm sau khi admin xem trước
    vi.mocked(cloud.listImages).mockResolvedValue([cloudFile(1), cloudFile(2), cloudFile(3), cloudFile(4, 1)]);

    const r = await cleanupOrphanImages({
      now: NOW,
      only: [`${FOLDER}/img1`, `${FOLDER}/img2`, `${FOLDER}/img4`, `${FOLDER}/khong-co`],
    });

    // img3 mồ côi nhưng admin không chọn -> không xóa; img4 còn mới -> không xóa
    expect(cloud.deleteImages).toHaveBeenCalledWith([`${FOLDER}/img1`]);
    expect(r.deleted).toEqual([`${FOLDER}/img1`]);
    expect(r.skipped).toEqual([`${FOLDER}/img2`, `${FOLDER}/img4`, `${FOLDER}/khong-co`]);
  });

  it('dryRun báo safetyTripped để trang admin cảnh báo trước', async () => {
    const files = Array.from({ length: SAFETY_MIN_COUNT + 1 }, (_, i) => cloudFile(i + 1));
    vi.mocked(cloud.listImages).mockResolvedValue(files);
    expect((await cleanupOrphanImages({ now: NOW, dryRun: true })).safetyTripped).toBe(true);
    vi.mocked(cloud.listImages).mockResolvedValue(files.slice(0, 2));
    expect((await cleanupOrphanImages({ now: NOW, dryRun: true })).safetyTripped).toBe(false);
  });

  it('chưa cấu hình Cloudinary -> 503', async () => {
    vi.mocked(cloud.isCloudinaryEnabled).mockReturnValue(false);
    await expect(cleanupOrphanImages()).rejects.toMatchObject({ statusCode: 503 });
    expect(cloud.listImages).not.toHaveBeenCalled();
  });
});

describe('startImageCleanupJob', () => {
  const logger = () => ({ info: vi.fn(), error: vi.fn() });

  it('không bật khi interval = 0 hoặc chưa cấu hình Cloudinary', () => {
    expect(startImageCleanupJob({ intervalHours: 0, logger: logger() })).toBeNull();
    vi.mocked(cloud.isCloudinaryEnabled).mockReturnValue(false);
    expect(startImageCleanupJob({ intervalHours: 24, logger: logger() })).toBeNull();
  });

  it('chạy sau mỗi chu kỳ, không chạy ngay lúc khởi động; stop() dừng hẳn', async () => {
    // Chỉ giả setInterval: các timer khác (I/O MongoDB) chạy thật
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    try {
      const log = logger();
      const job = startImageCleanupJob({ intervalHours: 1, logger: log });
      expect(cloud.listImages).not.toHaveBeenCalled();

      await vi.advanceTimersByTimeAsync(3600 * 1000);
      expect(cloud.listImages).toHaveBeenCalledTimes(1);
      await vi.waitFor(() => expect(log.info).toHaveBeenCalledWith({ area: 'image-cleanup' }, expect.stringContaining('Dọn ảnh')));

      job.stop();
      await vi.advanceTimersByTimeAsync(5 * 3600 * 1000);
      expect(cloud.listImages).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('lần chạy trước chưa xong thì bỏ qua, không chạy chồng', async () => {
    let finish;
    vi.mocked(cloud.listImages).mockImplementation(() => new Promise((r) => (finish = () => r([]))));
    const job = startImageCleanupJob({ intervalHours: 1, logger: logger() });
    try {
      const first = job.runOnce();
      expect(await job.runOnce()).toBeNull();
      expect(cloud.listImages).toHaveBeenCalledTimes(1);
      finish();
      expect(await first).toMatchObject({ scanned: 0 });
      // xong rồi thì chạy lại được
      vi.mocked(cloud.listImages).mockResolvedValue([]);
      expect(await job.runOnce()).toMatchObject({ scanned: 0 });
    } finally {
      job.stop();
    }
  });

  it('lỗi (Cloudinary sập, ngưỡng an toàn...) được ghi log, không ném ra ngoài làm sập server', async () => {
    vi.mocked(cloud.listImages).mockRejectedValue(new Error('Cloudinary down'));
    const log = logger();
    const job = startImageCleanupJob({ intervalHours: 1, logger: log });
    try {
      expect(await job.runOnce()).toBeNull();
      expect(log.error).toHaveBeenCalledWith(
        expect.objectContaining({ err: expect.objectContaining({ message: 'Cloudinary down' }) }),
        'Job dọn ảnh thất bại'
      );
    } finally {
      job.stop();
    }
  });

  it('formatCleanupResult', () => {
    const base = { scanned: 10, tooNew: 1, orphans: [{}, {}], deleted: ['a'], failed: ['b'] };
    expect(formatCleanupResult({ ...base, dryRun: false })).toBe(
      '10 ảnh, đã xóa 1 ảnh mồ côi, lỗi 1, 1 ảnh mồ côi còn mới (bỏ qua)'
    );
    expect(formatCleanupResult({ ...base, dryRun: true })).toBe(
      '10 ảnh, 2 ảnh mồ côi sẽ bị xóa, 1 ảnh mồ côi còn mới (bỏ qua)'
    );
  });
});

describe('parseHours (biến môi trường)', () => {
  it('trống/sai/âm -> mặc định, cho phép 0 để tắt', () => {
    expect(parseHours(undefined, 24)).toBe(24);
    expect(parseHours('', 24)).toBe(24);
    expect(parseHours('abc', 24)).toBe(24);
    expect(parseHours('-1', 24)).toBe(24);
    expect(parseHours('0', 24)).toBe(0);
    expect(parseHours('6', 24)).toBe(6);
    expect(parseHours('0.5', 24)).toBe(0.5);
  });
});

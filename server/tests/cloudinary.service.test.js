import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

// Giả lập SDK Cloudinary để kiểm tra phần bọc SDK (phân trang, lọc thư mục, đếm kết quả xóa)
const sdk = vi.hoisted(() => ({
  config: vi.fn(),
  api: { resources: vi.fn() },
  uploader: { destroy: vi.fn() },
}));
vi.mock('cloudinary', () => ({ v2: sdk }));

const { env } = await import('../src/config/env.js');
const { listImages, deleteImages } = await import('../src/services/media/cloudinary.service.js');
const { FOLDER } = await import('./helpers.js');

const original = { ...env.cloudinary };
beforeAll(() => Object.assign(env.cloudinary, { cloudName: 'demo', apiKey: 'k', apiSecret: 's', folder: FOLDER }));
afterAll(() => Object.assign(env.cloudinary, original));

const res = (id, created = '2026-11-20T00:00:00Z') => ({
  public_id: id,
  secure_url: `https://res.cloudinary.com/demo/image/upload/v1/${id}.jpg`,
  bytes: 1234,
  created_at: created,
});
const img = (id) => ({
  publicId: id,
  url: `https://res.cloudinary.com/demo/image/upload/v1/${id}.jpg`,
  bytes: 1234,
  createdAt: new Date('2026-11-20T00:00:00Z'),
});

beforeEach(() => {
  sdk.api.resources.mockReset();
  sdk.uploader.destroy.mockReset();
});

describe('listImages', () => {
  it('đi hết các trang bằng next_cursor, chỉ lấy ảnh trong thư mục của shop', async () => {
    sdk.api.resources
      .mockResolvedValueOnce({ resources: [res(`${FOLDER}/a`), res(`${FOLDER}/b`)], next_cursor: 'c1' })
      .mockResolvedValueOnce({ resources: [res('other/x'), res(`${FOLDER}/c`)] });

    const images = await listImages();

    expect(images).toEqual([
      img(`${FOLDER}/a`),
      img(`${FOLDER}/b`),
      img(`${FOLDER}/c`),
    ]);
    expect(sdk.api.resources).toHaveBeenCalledTimes(2);
    expect(sdk.api.resources.mock.calls[0][0]).toMatchObject({
      type: 'upload',
      resource_type: 'image',
      prefix: `${FOLDER}/`,
      max_results: 500,
      next_cursor: undefined,
    });
    expect(sdk.api.resources.mock.calls[1][0].next_cursor).toBe('c1');
  });

  it('lỗi Admin API -> ném lỗi (job sẽ không xóa gì)', async () => {
    sdk.api.resources.mockRejectedValue(new Error('Rate Limited'));
    await expect(listImages()).rejects.toThrow('Rate Limited');
  });
});

describe('deleteImages', () => {
  it('trả về ảnh đã xóa / lỗi; "not found" coi như đã xóa', async () => {
    sdk.uploader.destroy.mockImplementation(async (id) => {
      if (id.endsWith('ok')) return { result: 'ok' };
      if (id.endsWith('gone')) return { result: 'not found' };
      if (id.endsWith('weird')) return { result: 'error' };
      throw new Error('network');
    });
    const out = await deleteImages([`${FOLDER}/ok`, `${FOLDER}/gone`, `${FOLDER}/weird`, `${FOLDER}/boom`]);
    expect(out).toEqual({ deleted: [`${FOLDER}/ok`, `${FOLDER}/gone`], failed: [`${FOLDER}/weird`, `${FOLDER}/boom`] });
  });

  it('bỏ qua ảnh ngoài thư mục của shop và ảnh trùng', async () => {
    sdk.uploader.destroy.mockResolvedValue({ result: 'ok' });
    const out = await deleteImages(['other/x', `${FOLDER}/a`, `${FOLDER}/a`, null]);
    expect(sdk.uploader.destroy).toHaveBeenCalledTimes(1);
    expect(sdk.uploader.destroy).toHaveBeenCalledWith(`${FOLDER}/a`, { resource_type: 'image' });
    expect(out).toEqual({ deleted: [`${FOLDER}/a`], failed: [] });
  });

  it('chưa cấu hình Cloudinary -> không gọi SDK', async () => {
    env.cloudinary.apiSecret = '';
    try {
      expect(await deleteImages([`${FOLDER}/a`])).toEqual({ deleted: [], failed: [] });
      expect(sdk.uploader.destroy).not.toHaveBeenCalled();
    } finally {
      env.cloudinary.apiSecret = 's';
    }
  });
});

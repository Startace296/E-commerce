import Product from '../models/Product.js';
import Brand from '../models/Brand.js';
import { env } from '../config/env.js';
import AppError from '../utils/AppError.js';
import { deleteImages, isCloudinaryEnabled, listImages } from './cloudinary.service.js';

// Ngưỡng an toàn: định xóa nhiều hơn mức này thì dừng lại, trừ khi chạy với force.
// Tình huống cần chặn: server trỏ nhầm vào DB trống/DB khác nhưng dùng chung thư mục
// Cloudinary -> mọi ảnh đều "không ai dùng" và sẽ bị xóa sạch.
export const SAFETY_MIN_COUNT = 10;
export const SAFETY_MAX_RATIO = 0.5;

// Tất cả publicId đang được dùng (kể cả sản phẩm đang ẩn)
async function referencedPublicIds() {
  const [productIds, brandIds] = await Promise.all([
    Product.distinct('images.publicId'),
    Brand.distinct('logo.publicId'),
  ]);
  return new Set([...productIds, ...brandIds].filter(Boolean));
}

/**
 * Tìm và xóa ảnh mồ côi: ảnh trong CLOUDINARY_FOLDER mà không sản phẩm / thương hiệu nào dùng.
 * Ảnh mới upload chưa quá `minAgeHours` được bỏ qua: có thể admin đang mở form chưa lưu.
 *
 * @returns {{ scanned, tooNew, orphans: string[], deleted: string[], failed: string[], dryRun }}
 */
export async function cleanupOrphanImages({
  dryRun = false,
  force = false,
  minAgeHours = env.imageCleanup.minAgeHours,
  now = new Date(),
} = {}) {
  if (!isCloudinaryEnabled()) throw new AppError('Chưa cấu hình Cloudinary', 503);

  // Liệt kê Cloudinary TRƯỚC rồi mới đọc DB: ảnh được lưu vào sản phẩm trong lúc job chạy
  // sẽ có mặt trong danh sách đang dùng, không bị xóa nhầm.
  const images = await listImages();
  const inUse = await referencedPublicIds();

  const cutoff = now.getTime() - minAgeHours * 3600 * 1000;
  let tooNew = 0;
  const orphans = [];
  for (const img of images) {
    if (inUse.has(img.publicId)) continue;
    if (!(img.createdAt.getTime() <= cutoff)) {
      tooNew += 1; // createdAt lỗi (NaN) cũng rơi vào đây: không xóa khi không chắc
      continue;
    }
    orphans.push(img.publicId);
  }

  const result = { scanned: images.length, tooNew, orphans, deleted: [], failed: [], dryRun };
  if (dryRun || !orphans.length) return result;

  if (!force && orphans.length > SAFETY_MIN_COUNT && orphans.length > images.length * SAFETY_MAX_RATIO) {
    throw new AppError(
      `Dừng: định xóa ${orphans.length}/${images.length} ảnh (quá nửa thư mục). ` +
        'Kiểm tra MONGO_URI và CLOUDINARY_FOLDER có đúng môi trường không, ' +
        'rồi chạy lại với --force nếu chắc chắn.',
      409
    );
  }

  const { deleted, failed } = await deleteImages(orphans);
  return { ...result, deleted, failed };
}

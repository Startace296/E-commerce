import Product from '../../models/catalog/Product.js';
import Brand from '../../models/catalog/Brand.js';
import Review from '../../models/catalog/Review.js';
import { env } from '../../config/env.js';
import AppError from '../../utils/AppError.js';
import { deleteImages, isCloudinaryEnabled, listImages } from './cloudinary.service.js';

// Ngưỡng an toàn: định xóa nhiều hơn mức này thì dừng lại, trừ khi chạy với force.
// Tình huống cần chặn: server trỏ nhầm vào DB trống/DB khác nhưng dùng chung thư mục
// Cloudinary -> mọi ảnh đều "không ai dùng" và sẽ bị xóa sạch.
export const SAFETY_MIN_COUNT = 10;
export const SAFETY_MAX_RATIO = 0.5;

export function tripsSafety(orphanCount, scanned) {
  return orphanCount > SAFETY_MIN_COUNT && orphanCount > scanned * SAFETY_MAX_RATIO;
}

// Tất cả publicId đang được dùng (kể cả sản phẩm đang ẩn, đánh giá đang bị ẩn)
async function referencedPublicIds() {
  const [productIds, brandIds, reviewIds] = await Promise.all([
    Product.distinct('images.publicId'),
    Brand.distinct('logo.publicId'),
    Review.distinct('images.publicId'),
  ]);
  return new Set([...productIds, ...brandIds, ...reviewIds].filter(Boolean));
}

/**
 * Tìm và xóa ảnh mồ côi: ảnh trong CLOUDINARY_FOLDER mà không sản phẩm / thương hiệu nào dùng.
 * Ảnh mới upload chưa quá `minAgeHours` được bỏ qua: có thể admin đang mở form chưa lưu.
 *
 * `only`: chỉ xét các publicId này (nút trên trang admin: chỉ xóa đúng những ảnh admin đã
 * xem trước). Ảnh trong `only` mà giờ không còn là ảnh mồ côi (vừa được gắn vào sản phẩm)
 * thì không bị xóa và được trả về trong `skipped`.
 *
 * @returns {{ scanned, tooNew, minAgeHours, orphans: {publicId,url,bytes,createdAt}[],
 *   totalBytes, safetyTripped, deleted: string[], failed: string[], skipped: string[], dryRun }}
 */
export async function cleanupOrphanImages({
  dryRun = false,
  force = false,
  minAgeHours = env.imageCleanup.minAgeHours,
  only,
  now = new Date(),
} = {}) {
  if (!isCloudinaryEnabled()) throw new AppError('Chưa cấu hình Cloudinary', 503);

  // Liệt kê Cloudinary TRƯỚC rồi mới đọc DB: ảnh được lưu vào sản phẩm trong lúc job chạy
  // sẽ có mặt trong danh sách đang dùng, không bị xóa nhầm.
  const images = await listImages();
  const inUse = await referencedPublicIds();

  const cutoff = now.getTime() - minAgeHours * 3600 * 1000;
  let tooNew = 0;
  let orphans = [];
  for (const img of images) {
    if (inUse.has(img.publicId)) continue;
    if (!(img.createdAt.getTime() <= cutoff)) {
      tooNew += 1; // createdAt lỗi (NaN) cũng rơi vào đây: không xóa khi không chắc
      continue;
    }
    orphans.push(img);
  }

  let skipped = [];
  if (only) {
    const wanted = new Set(only);
    orphans = orphans.filter((img) => wanted.has(img.publicId));
    const found = new Set(orphans.map((img) => img.publicId));
    skipped = [...wanted].filter((id) => !found.has(id));
  }

  const result = {
    scanned: images.length,
    tooNew,
    minAgeHours,
    orphans,
    totalBytes: orphans.reduce((sum, img) => sum + (img.bytes || 0), 0),
    safetyTripped: tripsSafety(orphans.length, images.length),
    deleted: [],
    failed: [],
    skipped,
    dryRun,
  };
  if (dryRun || !orphans.length) return result;

  if (!force && result.safetyTripped) {
    throw new AppError(
      `Dừng: định xóa ${orphans.length}/${images.length} ảnh (quá nửa thư mục). ` +
        'Kiểm tra MONGO_URI và CLOUDINARY_FOLDER có đúng môi trường không. ' +
        'Chắc chắn thì xóa bắt buộc (--force / nút "Vẫn xóa").',
      409
    );
  }

  const { deleted, failed } = await deleteImages(orphans.map((img) => img.publicId));
  return { ...result, deleted, failed };
}

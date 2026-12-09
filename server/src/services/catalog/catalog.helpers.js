import mongoose from 'mongoose';
import AppError from '../../utils/AppError.js';
import { deleteImages } from '../media/cloudinary.service.js';

// Tìm document theo id, id sai định dạng hoặc không có -> 404 (không để lọt CastError 400)
export async function findByIdOr404(Model, id, message) {
  const doc = mongoose.isValidObjectId(id) ? await Model.findById(id) : null;
  if (!doc) throw new AppError(message, 404);
  return doc;
}

// Slug đã được document khác dùng -> 409, lỗi gắn vào field mà form đang hiển thị
export async function assertSlugFree(Model, slug, { excludeId, field = 'name', message }) {
  const filter = { slug };
  if (excludeId) filter._id = { $ne: excludeId };
  if (await Model.exists(filter)) throw new AppError(message, 409, { [field]: message });
}

// Xóa ảnh trên Cloudinary nhưng bỏ qua ảnh còn được sản phẩm/thương hiệu khác dùng
// (cùng 1 publicId có thể được gắn vào nhiều nơi). Gọi SAU khi đã lưu DB.
export async function deleteImagesIfUnused(publicIds = []) {
  const ids = [...new Set(publicIds.filter(Boolean))];
  if (!ids.length) return;
  const [products, brands, reviews] = await Promise.all([
    mongoose.model('Product').find({ 'images.publicId': { $in: ids } }, { 'images.publicId': 1 }).lean(),
    mongoose.model('Brand').find({ 'logo.publicId': { $in: ids } }, { 'logo.publicId': 1 }).lean(),
    mongoose.model('Review').find({ 'images.publicId': { $in: ids } }, { 'images.publicId': 1 }).lean(),
  ]);
  const inUse = new Set([
    ...products.flatMap((p) => p.images.map((img) => img.publicId)),
    ...brands.map((b) => b.logo?.publicId),
    ...reviews.flatMap((r) => r.images.map((img) => img.publicId)),
  ]);
  await deleteImages(ids.filter((id) => !inUse.has(id)));
}

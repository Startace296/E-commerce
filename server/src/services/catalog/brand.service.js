import Brand from '../../models/catalog/Brand.js';
import Product from '../../models/catalog/Product.js';
import AppError from '../../utils/AppError.js';
import { slugify } from '../../utils/slugify.js';
import { assertSlugFree, deleteImagesIfUnused, findByIdOr404 } from './catalog.helpers.js';

const NOT_FOUND = 'Không tìm thấy thương hiệu';
const TAKEN = 'Tên thương hiệu đã tồn tại';

export async function listBrands({ withCounts = false } = {}) {
  const brands = await Brand.find().sort({ name: 1 });
  if (!withCounts) return brands.map((b) => b.toJSON());

  const counts = await Product.aggregate([{ $group: { _id: '$brand', count: { $sum: 1 } } }]);
  const byId = new Map(counts.map((c) => [String(c._id), c.count]));
  return brands.map((b) => ({ ...b.toJSON(), productCount: byId.get(String(b._id)) || 0 }));
}

export async function getBrandBySlug(slug) {
  const brand = await Brand.findOne({ slug });
  if (!brand) throw new AppError(NOT_FOUND, 404);
  return brand;
}

export async function createBrand({ name, description, logo }) {
  const slug = slugify(name);
  await assertSlugFree(Brand, slug, { message: TAKEN });
  return Brand.create({ name, slug, description, logo });
}

export async function updateBrand(id, { name, description, logo }) {
  const brand = await findByIdOr404(Brand, id, NOT_FOUND);
  const slug = slugify(name);
  await assertSlugFree(Brand, slug, { excludeId: brand._id, message: TAKEN });

  const oldLogoId = brand.logo?.publicId;
  Object.assign(brand, { name, slug, description, logo });
  await brand.save();

  // Xóa logo cũ trên Cloudinary SAU khi lưu DB thành công
  if (oldLogoId && oldLogoId !== logo?.publicId) await deleteImagesIfUnused([oldLogoId]);
  return brand;
}

export async function deleteBrand(id) {
  const brand = await findByIdOr404(Brand, id, NOT_FOUND);
  const count = await Product.countDocuments({ brand: brand._id });
  if (count > 0) {
    throw new AppError(`Thương hiệu đang có ${count} sản phẩm, hãy chuyển hoặc xóa sản phẩm trước`, 409);
  }
  await brand.deleteOne();
  if (brand.logo?.publicId) await deleteImagesIfUnused([brand.logo.publicId]);
}

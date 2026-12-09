import Category from '../../models/catalog/Category.js';
import Product from '../../models/catalog/Product.js';
import AppError from '../../utils/AppError.js';
import { slugify } from '../../utils/slugify.js';
import { assertSlugFree, findByIdOr404 } from './catalog.helpers.js';

const NOT_FOUND = 'Không tìm thấy danh mục';
const TAKEN = 'Tên danh mục đã tồn tại';

// withCounts: kèm số sản phẩm của mỗi danh mục (trang admin cần để biết có xóa được không)
export async function listCategories({ withCounts = false } = {}) {
  const categories = await Category.find().sort({ name: 1 });
  if (!withCounts) return categories.map((c) => c.toJSON());

  const counts = await Product.aggregate([{ $group: { _id: '$category', count: { $sum: 1 } } }]);
  const byId = new Map(counts.map((c) => [String(c._id), c.count]));
  return categories.map((c) => ({ ...c.toJSON(), productCount: byId.get(String(c._id)) || 0 }));
}

export async function getCategoryBySlug(slug) {
  const category = await Category.findOne({ slug });
  if (!category) throw new AppError(NOT_FOUND, 404);
  return category;
}

export async function createCategory({ name, description }) {
  const slug = slugify(name);
  await assertSlugFree(Category, slug, { message: TAKEN });
  return Category.create({ name, slug, description });
}

// Đổi tên thì slug đổi theo (danh mục ít khi đổi tên, URL đẹp quan trọng hơn)
export async function updateCategory(id, { name, description }) {
  const category = await findByIdOr404(Category, id, NOT_FOUND);
  const slug = slugify(name);
  await assertSlugFree(Category, slug, { excludeId: category._id, message: TAKEN });
  Object.assign(category, { name, slug, description });
  return category.save();
}

// Không cho xóa danh mục còn sản phẩm: tránh sản phẩm trỏ tới danh mục không tồn tại
export async function deleteCategory(id) {
  const category = await findByIdOr404(Category, id, NOT_FOUND);
  const count = await Product.countDocuments({ category: category._id });
  if (count > 0) {
    throw new AppError(`Danh mục đang có ${count} sản phẩm, hãy chuyển hoặc xóa sản phẩm trước`, 409);
  }
  await category.deleteOne();
}

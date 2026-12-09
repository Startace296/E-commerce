import mongoose from 'mongoose';
import Review from '../../models/catalog/Review.js';
import Product from '../../models/catalog/Product.js';
import Order from '../../models/order/Order.js';
import AppError from '../../utils/AppError.js';
import { escapeRegex } from '../../utils/slugify.js';
import { deleteImagesIfUnused } from './catalog.helpers.js';

const NOT_FOUND = 'Không tìm thấy đánh giá';
const PRODUCT_NOT_FOUND = 'Không tìm thấy sản phẩm';

// ---------- Điểm trung bình (tính sẵn trên sản phẩm) ----------

/**
 * Tính lại điểm trung bình và số đánh giá đang hiện của sản phẩm, lưu vào Product.
 * timestamps: false: không đổi updatedAt (form sửa sản phẩm của admin dùng updatedAt để phát hiện
 * sửa chồng, đánh giá mới không được làm form đang mở bị báo "dữ liệu đã thay đổi").
 */
export async function recomputeProductRating(productId) {
  const [row] = await Review.aggregate([
    { $match: { product: new mongoose.Types.ObjectId(String(productId)), isHidden: false } },
    { $group: { _id: null, avg: { $avg: '$rating' }, count: { $sum: 1 } } },
  ]);
  const ratingAvg = row ? Math.round(row.avg * 10) / 10 : 0;
  const ratingCount = row?.count ?? 0;
  await Product.updateOne({ _id: productId }, { $set: { ratingAvg, ratingCount } }, { timestamps: false });
  return { ratingAvg, ratingCount };
}

// ---------- Công khai ----------

async function productBySlug(slug, { activeOnly = true } = {}) {
  const product = await Product.findOne({ slug: String(slug).toLowerCase(), ...(activeOnly && { isActive: true }) }, { _id: 1, name: 1, slug: 1 }).lean();
  if (!product) throw new AppError(PRODUCT_NOT_FOUND, 404);
  return product;
}

// Tên người đánh giá: hiện tên gọi (chữ cuối) + chữ cái đầu của họ, vd. "Nguyễn Thị Hòa" -> "Hòa N."
export function displayName(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return parts[0] || 'Khách hàng';
  return `${parts.at(-1)} ${parts[0][0].toUpperCase()}.`;
}

const publicReview = (r) => ({
  _id: r._id,
  rating: r.rating,
  comment: r.comment,
  images: r.images.map(({ url }) => ({ url })),
  variantName: r.variantName,
  author: displayName(r.user?.name),
  createdAt: r.createdAt,
  edited: Boolean(r.editedAt),
  // Không lộ admin nào trả lời
  reply: r.reply?.text ? { text: r.reply.text, at: r.reply.at } : null,
});

/** Đánh giá đang hiện của sản phẩm, lọc theo số sao / có ảnh, kèm tổng hợp (điểm, phân bố sao) */
export async function listProductReviews(slug, { page = 1, limit = 10, rating = null, withImages = false } = {}) {
  const product = await productBySlug(slug);
  const base = { product: product._id, isHidden: false };
  const filter = { ...base, ...(rating && { rating }), ...(withImages && { 'images.0': { $exists: true } }) };

  const [items, total, dist, imageCount] = await Promise.all([
    Review.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).populate('user', 'name').lean(),
    Review.countDocuments(filter),
    Review.aggregate([{ $match: base }, { $group: { _id: '$rating', n: { $sum: 1 } } }]),
    Review.countDocuments({ ...base, 'images.0': { $exists: true } }),
  ]);
  const distribution = Object.fromEntries([5, 4, 3, 2, 1].map((s) => [s, dist.find((d) => d._id === s)?.n ?? 0]));
  const count = Object.values(distribution).reduce((a, b) => a + b, 0);
  const sum = Object.entries(distribution).reduce((acc, [s, n]) => acc + Number(s) * n, 0);
  return {
    items: items.map(publicReview),
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
    summary: { average: count ? Math.round((sum / count) * 10) / 10 : 0, count, distribution, withImages: imageCount },
  };
}

// ---------- Khách ----------

// Đơn đã giao gần nhất có sản phẩm này: bằng chứng khách đã mua
function deliveredOrderWith(userId, productId) {
  return Order.findOne({ user: userId, status: 'delivered', 'items.product': productId }, { items: 1, deliveredAt: 1 })
    .sort({ deliveredAt: -1, _id: -1 })
    .lean();
}

const ownReview = (r) => ({ ...publicReview(r), images: r.images, isHidden: r.isHidden, hiddenReason: r.hiddenReason });

/** Khách đang xem trang sản phẩm: đã viết đánh giá chưa, có được viết không */
export async function myReviewState(userId, slug) {
  const product = await productBySlug(slug);
  const review = await Review.findOne({ product: product._id, user: userId }).populate('user', 'name').lean();
  if (review) return { canReview: false, review: ownReview(review), reason: '' };
  const order = await deliveredOrderWith(userId, product._id);
  return order
    ? { canReview: true, review: null, reason: '' }
    : { canReview: false, review: null, reason: 'Chỉ khách đã mua và nhận hàng mới đánh giá được sản phẩm này.' };
}

async function removedImages(before, after) {
  const keep = new Set(after.map((i) => i.publicId));
  const gone = before.map((i) => i.publicId).filter((id) => id && !keep.has(id));
  if (gone.length) await deleteImagesIfUnused(gone).catch(() => {});
}

export async function createReview(userId, slug, data) {
  const product = await productBySlug(slug);
  const order = await deliveredOrderWith(userId, product._id);
  if (!order) throw new AppError('Chỉ khách đã mua và nhận hàng mới đánh giá được sản phẩm này', 403);
  const line = order.items.find((i) => String(i.product) === String(product._id));

  let review;
  try {
    review = await Review.create({ ...data, product: product._id, user: userId, order: order._id, variantName: line?.variantName ?? '' });
  } catch (err) {
    if (err?.code === 11000) throw new AppError('Bạn đã đánh giá sản phẩm này. Hãy sửa đánh giá cũ.', 409);
    throw err;
  }
  await recomputeProductRating(product._id);
  return ownReview(await review.populate('user', 'name'));
}

async function findOwn(userId, id) {
  const review = mongoose.isValidObjectId(id) ? await Review.findOne({ _id: id, user: userId }) : null;
  if (!review) throw new AppError(NOT_FOUND, 404);
  return review;
}

/** Khách sửa đánh giá của mình. Đánh giá đang bị admin ẩn thì vẫn ẩn. */
export async function updateReview(userId, id, data) {
  const review = await findOwn(userId, id);
  const before = review.images.map((i) => i.toObject());
  review.set({ ...data, editedAt: new Date() });
  await review.save();
  await removedImages(before, review.images);
  await recomputeProductRating(review.product);
  return ownReview(await review.populate('user', 'name'));
}

export async function deleteReview(userId, id) {
  const review = await findOwn(userId, id);
  await review.deleteOne();
  await removedImages(review.images, []);
  await recomputeProductRating(review.product);
}

// ---------- Admin ----------

export async function adminListReviews({ page = 1, limit = 20, rating = null, status = null, q = '' } = {}) {
  const filter = {};
  if (rating) filter.rating = rating;
  if (status === 'hidden') filter.isHidden = true;
  else if (status === 'visible') filter.isHidden = false;
  if (q) {
    const products = await Product.find({ searchName: { $regex: escapeRegex(q.toLowerCase()) } }, { _id: 1 }).limit(100).lean();
    filter.$or = [{ comment: { $regex: escapeRegex(q), $options: 'i' } }, { product: { $in: products.map((p) => p._id) } }];
  }
  const [items, total, counts] = await Promise.all([
    Review.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('user', 'name email')
      .populate('product', 'name slug images')
      .lean(),
    Review.countDocuments(filter),
    Review.aggregate([{ $group: { _id: '$isHidden', n: { $sum: 1 } } }]),
  ]);
  const hidden = counts.find((c) => c._id === true)?.n ?? 0;
  const visible = counts.find((c) => c._id === false)?.n ?? 0;
  return {
    items: items.map((r) => ({
      _id: r._id,
      rating: r.rating,
      comment: r.comment,
      images: r.images,
      variantName: r.variantName,
      isHidden: r.isHidden,
      hiddenReason: r.hiddenReason,
      reply: r.reply?.text ? { text: r.reply.text, at: r.reply.at } : null,
      createdAt: r.createdAt,
      user: r.user ? { _id: r.user._id, name: r.user.name, email: r.user.email } : null,
      product: r.product ? { _id: r.product._id, name: r.product.name, slug: r.product.slug, image: r.product.images?.[0]?.url ?? null } : null,
    })),
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
    counts: { all: hidden + visible, visible, hidden },
  };
}

/**
 * Admin trả lời đánh giá; text rỗng = xóa câu trả lời.
 * @returns {{ review: { _id, reply }, notify: null | { review, product, user, reply } }}
 *   notify có giá trị khi đây là LẦN ĐẦU trả lời (để gửi email báo khách; sửa câu trả lời thì không gửi lại).
 */
export async function setReviewReply(id, adminId, { text }) {
  const update = text ? { $set: { reply: { text, at: new Date(), by: adminId } } } : { $set: { reply: null } };
  // returnDocument 'before': biết trước đó đã có câu trả lời chưa. timestamps: false: không đổi updatedAt của khách.
  const before = mongoose.isValidObjectId(id)
    ? await Review.findByIdAndUpdate(id, update, { returnDocument: 'before', timestamps: false, runValidators: true })
        .populate('user', 'name email')
        .populate('product', 'name slug')
        .lean()
    : null;
  if (!before) throw new AppError(NOT_FOUND, 404);
  const after = await Review.findById(id, { reply: 1 }).lean();
  const reply = after?.reply?.text ? { text: after.reply.text, at: after.reply.at } : null;
  const firstReply = Boolean(reply) && !before.reply?.text;
  return {
    review: { _id: before._id, reply },
    notify: firstReply && before.user && before.product ? { review: before, product: before.product, user: before.user, reply } : null,
  };
}

/** Admin ẩn / hiện đánh giá; điểm trung bình tính lại ngay */
export async function setReviewHidden(id, { hidden, reason = '' }) {
  const review = mongoose.isValidObjectId(id)
    ? await Review.findByIdAndUpdate(id, { $set: { isHidden: hidden, hiddenReason: hidden ? reason : '' } }, { returnDocument: 'after' })
    : null;
  if (!review) throw new AppError(NOT_FOUND, 404);
  await recomputeProductRating(review.product);
  return review;
}

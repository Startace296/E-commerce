import mongoose from 'mongoose';
import imageSchema from '../schemas/image.schema.js';
import { slugify } from '../../utils/slugify.js';

export const MAX_IMAGES = 10;
export const MAX_VARIANTS = 20;
export const MAX_TEXT = 5000;

// Loại da sản phẩm phù hợp. Key dùng trên URL (?skin=dau), label hiển thị.
// Client có bản sao ở client/src/lib/catalog.js: thêm loại mới thì sửa cả hai.
// Sản phẩm không dành riêng cho da (son, nước hoa, tóc) để mảng rỗng.
export const SKIN_TYPES = {
  dau: 'Da dầu',
  kho: 'Da khô',
  'hon-hop': 'Da hỗn hợp',
  'nhay-cam': 'Da nhạy cảm',
  thuong: 'Da thường',
};

// Biến thể = một lựa chọn mua được của sản phẩm (thường là dung tích: 30ml, 50ml...).
// Mỗi biến thể có giá và tồn kho riêng. Giữ _id để giỏ hàng/đơn hàng sau này trỏ tới
// đúng biến thể; khi sửa sản phẩm, client gửi lại _id của biến thể cũ.
const variantSchema = new mongoose.Schema({
  name: { type: String, required: [true, 'Vui lòng nhập tên biến thể'], trim: true, maxlength: 50 },
  sku: { type: String, required: true, trim: true, uppercase: true, maxlength: 64 },
  price: { type: Number, required: [true, 'Vui lòng nhập giá'], min: 0 },
  // Giá gốc (gạch ngang) khi đang giảm giá; phải lớn hơn price
  compareAtPrice: { type: Number, default: null, min: 0 },
  stock: { type: Number, default: 0, min: 0 },
});

const productSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, 'Vui lòng nhập tên sản phẩm'], trim: true, maxlength: 200 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    description: { type: String, trim: true, maxlength: MAX_TEXT, default: '' },
    // Tab "Thành phần" và "Cách dùng" ở trang chi tiết (văn bản thuần, xuống dòng giữ nguyên)
    ingredients: { type: String, trim: true, maxlength: MAX_TEXT, default: '' },
    usage: { type: String, trim: true, maxlength: MAX_TEXT, default: '' },
    skinTypes: { type: [{ type: String, enum: Object.keys(SKIN_TYPES) }], default: [] },
    category: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true },
    brand: { type: mongoose.Schema.Types.ObjectId, ref: 'Brand', required: true },
    // Ảnh đầu tiên là ảnh đại diện
    images: {
      type: [imageSchema],
      validate: [(v) => v.length <= MAX_IMAGES, `Tối đa ${MAX_IMAGES} ảnh`],
    },
    variants: {
      type: [variantSchema],
      validate: [
        (v) => v.length >= 1 && v.length <= MAX_VARIANTS,
        `Sản phẩm cần từ 1 đến ${MAX_VARIANTS} biến thể`,
      ],
    },
    isActive: { type: Boolean, default: true },
    // Số đã bán, dùng cho "Bán chạy". Do hệ thống cập nhật (đơn hàng ở giai đoạn sau),
    // admin không sửa qua form; seed đặt sẵn số mẫu.
    soldCount: { type: Number, default: 0, min: 0 },

    // Tính sẵn từ variants (pre validate) để lọc/sắp xếp theo giá, tồn kho mà không cần $unwind
    minPrice: { type: Number, default: 0 },
    maxPrice: { type: Number, default: 0 },
    totalStock: { type: Number, default: 0 },
    // Tên không dấu, dùng để tìm kiếm: gõ "kem chong nang" vẫn ra "Kem chống nắng"
    searchName: { type: String, select: false },
    // Điểm đánh giá trung bình (1 chữ số thập phân) và số đánh giá đang hiện; hệ thống tự tính
    ratingAvg: { type: Number, default: 0, min: 0, max: 5 },
    ratingCount: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);

productSchema.index({ category: 1, isActive: 1 });
productSchema.index({ brand: 1, isActive: 1 });
productSchema.index({ isActive: 1, createdAt: -1 });
productSchema.index({ isActive: 1, soldCount: -1 });
productSchema.index({ isActive: 1, minPrice: 1 });
productSchema.index({ isActive: 1, ratingAvg: -1, ratingCount: -1 });
productSchema.index({ skinTypes: 1, isActive: 1 });
// SKU không được trùng giữa các sản phẩm (trong cùng 1 sản phẩm kiểm tra ở hook dưới,
// vì unique index của mảng không chặn trùng trong cùng 1 document)
productSchema.index({ 'variants.sku': 1 }, { unique: true });

productSchema.pre('validate', function () {
  const variants = this.variants || [];

  const seen = { name: new Set(), sku: new Set() };
  variants.forEach((v, i) => {
    const name = v.name?.toLowerCase();
    if (name && seen.name.has(name)) this.invalidate(`variants.${i}.name`, 'Tên biến thể bị trùng');
    if (v.sku && seen.sku.has(v.sku)) this.invalidate(`variants.${i}.sku`, 'SKU bị trùng');
    seen.name.add(name);
    seen.sku.add(v.sku);
    if (v.compareAtPrice != null && v.compareAtPrice <= v.price) {
      this.invalidate(`variants.${i}.compareAtPrice`, 'Giá gốc phải lớn hơn giá bán');
    }
  });

  const prices = variants.map((v) => v.price).filter((p) => typeof p === 'number');
  this.minPrice = prices.length ? Math.min(...prices) : 0;
  this.maxPrice = prices.length ? Math.max(...prices) : 0;
  this.totalStock = variants.reduce((sum, v) => sum + (v.stock || 0), 0);
  this.searchName = slugify(this.name).replace(/-/g, ' ');
});

productSchema.set('toJSON', {
  transform(doc, ret) {
    delete ret.__v;
    delete ret.searchName;
    return ret;
  },
});

export default mongoose.model('Product', productSchema);

import mongoose from 'mongoose';

const categorySchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, 'Vui lòng nhập tên danh mục'], trim: true, maxlength: 60 },
    // Sinh từ name trong service; unique nên 2 tên chỉ khác hoa/thường hoặc dấu sẽ bị từ chối
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    description: { type: String, trim: true, maxlength: 500, default: '' },
  },
  { timestamps: true }
);

categorySchema.set('toJSON', {
  transform(doc, ret) {
    delete ret.__v;
    return ret;
  },
});

export default mongoose.model('Category', categorySchema);

import mongoose from 'mongoose';
import imageSchema from '../schemas/image.schema.js';

const brandSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, 'Vui lòng nhập tên thương hiệu'], trim: true, maxlength: 60 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    description: { type: String, trim: true, maxlength: 500, default: '' },
    logo: { type: imageSchema, default: null },
  },
  { timestamps: true }
);

brandSchema.set('toJSON', {
  transform(doc, ret) {
    delete ret.__v;
    return ret;
  },
});

export default mongoose.model('Brand', brandSchema);

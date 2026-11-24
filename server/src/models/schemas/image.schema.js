import mongoose from 'mongoose';

// Ảnh lưu trên Cloudinary: url để hiển thị, publicId để xóa trên Cloudinary.
// publicId = null với ảnh ngoài (ví dụ ảnh mẫu của script seed) -> không bao giờ bị xóa.
const imageSchema = new mongoose.Schema(
  {
    url: { type: String, required: true, trim: true },
    publicId: { type: String, default: null },
  },
  { _id: false }
);

export default imageSchema;

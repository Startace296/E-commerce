import multer from 'multer';
import AppError from '../utils/AppError.js';
import { isCloudinaryEnabled } from '../services/media/cloudinary.service.js';

export const MAX_IMAGE_SIZE = 5 * 1024 * 1024; // 5MB
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];

// Giữ file trong RAM (không ghi ra đĩa) rồi đẩy thẳng lên Cloudinary.
// Mỗi request 1 ảnh: request nhỏ, client upload song song và hiện tiến độ từng ảnh.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_SIZE, files: 1 },
  fileFilter(req, file, cb) {
    if (ALLOWED_TYPES.includes(file.mimetype)) return cb(null, true);
    cb(new AppError('Chỉ nhận ảnh JPG, PNG, WEBP hoặc AVIF', 400));
  },
});

// Chưa cấu hình Cloudinary -> báo 503 rõ ràng trước khi đọc file
export function requireCloudinary(req, res, next) {
  if (!isCloudinaryEnabled()) {
    return next(new AppError('Chưa cấu hình Cloudinary trên server (xem server/.env.example)', 503));
  }
  next();
}

// Đổi lỗi của multer sang thông báo tiếng Việt
export function singleImage(field = 'image') {
  const handler = upload.single(field);
  return (req, res, next) =>
    handler(req, res, (err) => {
      if (!err) {
        if (!req.file) return next(new AppError('Vui lòng chọn ảnh', 400));
        return next();
      }
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') return next(new AppError('Ảnh tối đa 5MB', 413));
        return next(new AppError('Chỉ upload 1 ảnh mỗi lần, field "image"', 400));
      }
      next(err);
    });
}

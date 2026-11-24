import AppError from '../utils/AppError.js';

export function notFound(req, res, next) {
  res.status(404).json({ message: `Not found: ${req.originalUrl}` });
}

// Chuyển lỗi của Mongoose / body-parser thành status code phù hợp thay vì 500
function normalize(err) {
  if (err.statusCode) return err;
  if (err.type === 'entity.parse.failed') {
    return Object.assign(err, { statusCode: 400, message: 'JSON không hợp lệ' });
  }
  if (err.name === 'ValidationError') {
    const errors = Object.fromEntries(Object.entries(err.errors).map(([k, v]) => [k, v.message]));
    return Object.assign(err, { statusCode: 400, message: 'Dữ liệu không hợp lệ', errors });
  }
  if (err.name === 'CastError') {
    return Object.assign(err, { statusCode: 400, message: `Giá trị không hợp lệ: ${err.path}` });
  }
  if (err.code === 11000) {
    const field = Object.keys(err.keyValue || {})[0] || 'field';
    const message = `${field} đã tồn tại`;
    return Object.assign(err, { statusCode: 409, message, errors: { [field]: message } });
  }
  return err;
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  const e = normalize(err);
  const status = e.statusCode || 500;
  const isProd = process.env.NODE_ENV === 'production';
  // Lỗi bất ngờ (bug, mất kết nối DB...) khác với AppError có chủ đích (vd. 503 chưa cấu hình
  // Cloudinary): chỉ lỗi bất ngờ mới cần log và kèm stack.
  const unexpected = status >= 500 && !(e instanceof AppError);
  if (unexpected && process.env.NODE_ENV !== 'test') console.error(e);

  res.status(status).json({
    message: unexpected && isProd ? 'Internal Server Error' : e.message || 'Internal Server Error',
    ...(e.errors && { errors: e.errors }),
    // Stack chỉ hữu ích cho lỗi bất ngờ khi dev
    ...(process.env.NODE_ENV === 'development' && unexpected && { stack: e.stack }),
  });
}

import AppError from '../utils/AppError.js';

// Chạy validator trên req.body trước khi vào controller.
// Validator trả { errors, data }: có lỗi -> 400 kèm lỗi từng field;
// hợp lệ -> thay req.body bằng data đã làm sạch (trim, lowercase, chỉ giữ field cho phép).
export const validate = (validator) => (req, res, next) => {
  const { errors, data } = validator(req.body);
  if (Object.keys(errors).length > 0) {
    return next(new AppError('Dữ liệu không hợp lệ', 400, errors));
  }
  req.body = data;
  next();
};

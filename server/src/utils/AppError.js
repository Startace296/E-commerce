// Lỗi có chủ đích (4xx) kèm status code, và tùy chọn lỗi theo từng field cho form
export default class AppError extends Error {
  constructor(message, statusCode = 500, errors) {
    super(message);
    this.statusCode = statusCode;
    if (errors) this.errors = errors;
  }
}

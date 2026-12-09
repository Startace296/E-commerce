import { Router } from 'express';
import * as c from '../../controllers/ai/chat.controller.js';
import { optionalAuth } from '../../middlewares/auth.middleware.js';
import { chatLimiter } from '../../middlewares/rateLimit.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { validateChat } from '../../validators/ai/chat.validator.js';

// Trợ lý AI: khách chưa đăng nhập vẫn hỏi được. Đã đăng nhập thì server biết là ai
// (rate limit theo tài khoản; tool đơn hàng sau này dùng req.user, không tin dữ liệu model gửi).
export default Router()
  .get('/status', c.status)
  .post('/', optionalAuth, chatLimiter, validate(validateChat), c.chat);

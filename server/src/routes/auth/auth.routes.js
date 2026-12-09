import { Router } from 'express';
import {
  register,
  login,
  refresh,
  logout,
  logoutAll,
  changePassword,
  getMe,
} from '../../controllers/auth/auth.controller.js';
import { protect } from '../../middlewares/auth.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import {
  loginLimiter,
  loginEmailLimiter,
  registerLimiter,
  refreshLimiter,
  changePasswordLimiter,
} from '../../middlewares/rateLimit.middleware.js';
import {
  validateChangePassword,
  validateLogin,
  validateRegister,
} from '../../validators/auth/auth.validator.js';

const router = Router();

// Thứ tự: rate limit -> (protect) -> validate -> controller
// Rate limit đứng trước validate để request rác cũng bị tính và chặn.
router.post('/register', registerLimiter, validate(validateRegister), register);
router.post('/login', loginEmailLimiter, loginLimiter, validate(validateLogin), login);
router.post('/refresh', refreshLimiter, refresh);
router.post('/logout', logout);
router.post('/logout-all', protect, logoutAll);
router.patch(
  '/password',
  protect,
  changePasswordLimiter,
  validate(validateChangePassword),
  changePassword
);
router.get('/me', protect, getMe);

export default router;

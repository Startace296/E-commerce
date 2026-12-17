import { Router } from 'express';
import {
  register,
  login,
  refresh,
  logout,
  logoutAll,
  changePassword,
  getMe,
  forgotPassword,
  resetPassword,
  verifyEmail,
  resendVerification,
} from '../../controllers/auth/auth.controller.js';
import { protect } from '../../middlewares/auth.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import {
  loginLimiter,
  loginEmailLimiter,
  registerLimiter,
  refreshLimiter,
  changePasswordLimiter,
  forgotIpLimiter,
  forgotEmailLimiter,
  emailTokenLimiter,
  resendVerifyLimiter,
} from '../../middlewares/rateLimit.middleware.js';
import {
  validateChangePassword,
  validateLogin,
  validateRegister,
  validateForgotPassword,
  validateResetPassword,
  validateVerifyEmail,
  validateResendVerification,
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
router.post(
  '/forgot-password',
  forgotIpLimiter,
  forgotEmailLimiter,
  validate(validateForgotPassword),
  forgotPassword
);
router.post('/reset-password', emailTokenLimiter, validate(validateResetPassword), resetPassword);
router.post('/verify-email', emailTokenLimiter, validate(validateVerifyEmail), verifyEmail);
router.post(
  '/verify-email/resend',
  protect,
  resendVerifyLimiter,
  validate(validateResendVerification),
  resendVerification
);
router.get('/me', protect, getMe);

export default router;

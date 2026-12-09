import { Router } from 'express';
import * as c from '../../controllers/auth/account.controller.js';
import { protect } from '../../middlewares/auth.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { validateAddress, validateProfile } from '../../validators/auth/account.validator.js';

// Hồ sơ, sổ địa chỉ: mọi route cần đăng nhập
const accountRoutes = Router()
  .use(protect)
  .patch('/profile', validate(validateProfile), c.updateProfile)
  .get('/addresses', c.listAddresses)
  .post('/addresses', validate(validateAddress), c.addAddress)
  .put('/addresses/:id', validate(validateAddress), c.updateAddress)
  .delete('/addresses/:id', c.deleteAddress)
  .patch('/addresses/:id/default', c.setDefaultAddress);

export default accountRoutes;

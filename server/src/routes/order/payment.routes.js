import { Router } from 'express';
import * as c from '../../controllers/order/payment.controller.js';

// Công khai: kết quả MoMo được xác thực bằng chữ ký (HMAC-SHA256 với secretKey của shop)
export default Router()
  .get('/methods', c.listMethods)
  .post('/momo/ipn', c.momoIpn)
  .post('/momo/return', c.momoReturn);

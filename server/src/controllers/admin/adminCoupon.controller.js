import * as coupons from '../../services/order/coupon.service.js';
import { parseAdminOrderQuery } from '../../validators/order/shop.validator.js';
import { COUPON_STATES } from '../../validators/order/coupon.validator.js';

// Admin: mã giảm giá. Dữ liệu ghi đã được validate(validateCoupon) làm sạch.

export async function list(req, res) {
  const { page, limit, q } = parseAdminOrderQuery(req.query);
  const state = COUPON_STATES.includes(req.query.state) ? req.query.state : null;
  res.json(await coupons.adminListCoupons({ page, limit, q, state }));
}

export async function create(req, res) {
  res.status(201).json({ coupon: await coupons.createCoupon(req.body) });
}

export async function update(req, res) {
  res.json({ coupon: await coupons.updateCoupon(req.params.id, req.body) });
}

export async function setStatus(req, res) {
  res.json({ coupon: await coupons.updateCoupon(req.params.id, { isActive: req.body.isActive }) });
}

export async function remove(req, res) {
  await coupons.deleteCoupon(req.params.id);
  res.status(204).end();
}

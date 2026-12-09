import * as account from '../../services/auth/account.service.js';

// Hồ sơ và sổ địa chỉ của user đang đăng nhập (mọi route đều qua protect).
// Dữ liệu ghi đã được validate() làm sạch (xem routes).

export async function updateProfile(req, res) {
  const user = await account.updateProfile(req.user._id, req.body);
  res.json({ user: user.toJSON() });
}

export async function listAddresses(req, res) {
  res.json({ addresses: await account.listAddresses(req.user._id) });
}

export async function addAddress(req, res) {
  res.status(201).json(await account.addAddress(req.user._id, req.body));
}

export async function updateAddress(req, res) {
  res.json(await account.updateAddress(req.user._id, req.params.id, req.body));
}

export async function deleteAddress(req, res) {
  res.json({ addresses: await account.deleteAddress(req.user._id, req.params.id) });
}

export async function setDefaultAddress(req, res) {
  res.json({ addresses: await account.setDefaultAddress(req.user._id, req.params.id) });
}

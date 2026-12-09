import User, { MAX_ADDRESSES } from '../../models/auth/User.js';
import AppError from '../../utils/AppError.js';

// Hồ sơ và sổ địa chỉ của user đang đăng nhập.

async function loadUser(userId) {
  const user = await User.findById(userId);
  if (!user) throw new AppError('Không tìm thấy tài khoản', 404);
  return user;
}

function findAddress(user, addressId) {
  const address = user.addresses.id(addressId);
  if (!address) throw new AppError('Không tìm thấy địa chỉ', 404);
  return address;
}

// Đúng 1 địa chỉ mặc định khi sổ có địa chỉ: chọn cái được chỉ định, hoặc giữ cái cũ,
// hoặc (cái mặc định vừa bị xóa) lấy địa chỉ đầu tiên.
function normalizeDefault(user, preferId) {
  const list = user.addresses;
  if (!list.length) return;
  const target = preferId ? list.id(preferId) : list.find((a) => a.isDefault) || list[0];
  list.forEach((a) => {
    a.isDefault = a._id.equals(target._id);
  });
}

// Mặc định đứng đầu, còn lại theo thứ tự thêm
const sorted = (user) => [...user.addresses].sort((a, b) => Number(b.isDefault) - Number(a.isDefault));

export async function updateProfile(userId, { name, phone }) {
  const user = await loadUser(userId);
  user.set({ name, phone });
  await user.save();
  return user;
}

export async function listAddresses(userId) {
  return sorted(await loadUser(userId));
}

export async function addAddress(userId, data) {
  const user = await loadUser(userId);
  if (user.addresses.length >= MAX_ADDRESSES) {
    throw new AppError(`Sổ địa chỉ tối đa ${MAX_ADDRESSES} địa chỉ`, 409);
  }
  const { isDefault, ...fields } = data;
  user.addresses.push(fields);
  const added = user.addresses[user.addresses.length - 1];
  // Địa chỉ đầu tiên tự thành mặc định
  normalizeDefault(user, isDefault || user.addresses.length === 1 ? added._id : null);
  await user.save();
  return { address: added, addresses: sorted(user) };
}

export async function updateAddress(userId, addressId, data) {
  const user = await loadUser(userId);
  const address = findAddress(user, addressId);
  const { isDefault, ...fields } = data;
  address.set(fields);
  normalizeDefault(user, isDefault ? address._id : null);
  await user.save();
  return { address, addresses: sorted(user) };
}

export async function deleteAddress(userId, addressId) {
  const user = await loadUser(userId);
  findAddress(user, addressId).deleteOne();
  normalizeDefault(user, null);
  await user.save();
  return sorted(user);
}

export async function setDefaultAddress(userId, addressId) {
  const user = await loadUser(userId);
  findAddress(user, addressId);
  normalizeDefault(user, addressId);
  await user.save();
  return sorted(user);
}

/** Địa chỉ trong sổ -> object thuần để chép vào đơn hàng */
export async function getAddressSnapshot(userId, addressId) {
  const user = await loadUser(userId);
  const { fullName, phone, province, district, ward, street } = findAddress(user, addressId);
  return { fullName, phone, province, district, ward, street };
}

/** Lưu địa chỉ vừa dùng khi đặt hàng vào sổ (bỏ qua nếu sổ đầy hoặc đã có y hệt) */
export async function saveAddressIfNew(userId, address) {
  const user = await loadUser(userId);
  const same = user.addresses.some((a) =>
    ['fullName', 'phone', 'province', 'district', 'ward', 'street'].every((f) => a[f] === address[f])
  );
  if (same || user.addresses.length >= MAX_ADDRESSES) return false;
  user.addresses.push(address);
  normalizeDefault(user, user.addresses.length === 1 ? user.addresses[0]._id : null);
  await user.save();
  return true;
}

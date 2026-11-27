// Validator thuần cho hồ sơ và sổ địa chỉ: nhận body thô, trả { errors, data } (đã làm sạch).

const str = (v) => (typeof v === 'string' ? v.trim() : '');

// Số điện thoại Việt Nam (di động): 10 số bắt đầu 03/05/07/08/09.
// Chấp nhận khoảng trắng, dấu chấm, gạch nối và đầu +84; lưu dạng 0xxxxxxxxx.
export function normalizePhone(raw) {
  const compact = str(raw).replace(/[\s.-]/g, '').replace(/^\+84/, '0');
  return /^0[35789]\d{8}$/.test(compact) ? compact : null;
}

const ADDRESS_LIMITS = {
  fullName: ['Họ tên người nhận', 50],
  province: ['Tỉnh / thành phố', 100],
  district: ['Quận / huyện', 100],
  ward: ['Phường / xã', 100],
  street: ['Số nhà, tên đường', 200],
};

/** Địa chỉ giao hàng. prefix: key lỗi dạng "address.phone" khi nằm trong body checkout */
export function validateAddressFields(raw = {}, prefix = '') {
  const errors = {};
  const data = {};
  const key = (f) => `${prefix}${f}`;
  const body = raw && typeof raw === 'object' ? raw : {};

  for (const [field, [label, max]] of Object.entries(ADDRESS_LIMITS)) {
    const value = str(body[field]);
    if (!value) errors[key(field)] = `Vui lòng nhập ${label.toLowerCase()}`;
    else if (value.length > max) errors[key(field)] = `${label} tối đa ${max} ký tự`;
    data[field] = value;
  }

  if (!str(body.phone)) errors[key('phone')] = 'Vui lòng nhập số điện thoại';
  else {
    const phone = normalizePhone(body.phone);
    if (!phone) errors[key('phone')] = 'Số điện thoại không hợp lệ (10 số, vd. 0912345678)';
    data.phone = phone ?? str(body.phone);
  }
  return { errors, data };
}

// POST / PUT /api/account/addresses
export function validateAddress(body = {}) {
  const { errors, data } = validateAddressFields(body);
  if (body.isDefault !== undefined && typeof body.isDefault !== 'boolean') errors.isDefault = 'Giá trị không hợp lệ';
  return { errors, data: { ...data, isDefault: body.isDefault === true } };
}

// PATCH /api/account/profile { name, phone }. Email không đổi ở đây (cần xác minh email mới).
export function validateProfile(body = {}) {
  const errors = {};
  const name = str(body.name);
  if (!name) errors.name = 'Vui lòng nhập họ tên';
  else if (name.length > 50) errors.name = 'Họ tên tối đa 50 ký tự';

  let phone = '';
  if (str(body.phone)) {
    phone = normalizePhone(body.phone);
    if (!phone) errors.phone = 'Số điện thoại không hợp lệ (10 số, vd. 0912345678)';
  }
  return { errors, data: { name, phone: phone || '' } };
}

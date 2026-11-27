import mongoose from 'mongoose';

// Địa chỉ giao hàng: dùng trong sổ địa chỉ của user (có _id) và chép nguyên vào đơn hàng
// (đơn giữ địa chỉ tại thời điểm đặt, user sửa sổ địa chỉ sau đó không làm đổi đơn cũ).
export const ADDRESS_FIELDS = ['fullName', 'phone', 'province', 'district', 'ward', 'street'];

export const addressFields = {
  fullName: { type: String, required: true, trim: true, maxlength: 50 },
  phone: { type: String, required: true, trim: true, maxlength: 15 },
  province: { type: String, required: true, trim: true, maxlength: 100 },
  district: { type: String, required: true, trim: true, maxlength: 100 },
  ward: { type: String, required: true, trim: true, maxlength: 100 },
  street: { type: String, required: true, trim: true, maxlength: 200 },
};

// Trong sổ địa chỉ: có _id để sửa / xóa / đặt mặc định
export const savedAddressSchema = new mongoose.Schema({
  ...addressFields,
  isDefault: { type: Boolean, default: false },
});

// Trong đơn hàng: bản chụp, không cần _id
export const addressSnapshotSchema = new mongoose.Schema(addressFields, { _id: false });

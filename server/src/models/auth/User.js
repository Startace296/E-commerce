import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { savedAddressSchema } from '../schemas/address.schema.js';
import { userSearchKeywords } from '../../utils/search.js';

export const ROLES = ['user', 'admin'];
export const MAX_ADDRESSES = 10;
const SALT_ROUNDS = 10;

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, 'Vui lòng nhập họ tên'], trim: true, maxlength: 50 },
    email: {
      type: String,
      required: [true, 'Vui lòng nhập email'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Email không hợp lệ'],
    },
    password: {
      type: String,
      required: [true, 'Vui lòng nhập mật khẩu'],
      minlength: [6, 'Mật khẩu tối thiểu 6 ký tự'],
      select: false,
    },
    role: { type: String, enum: ROLES, default: 'user' },
    // false: đăng ký xong chưa bấm link xác thực -> chưa đặt hàng được.
    // Không có giá trị (tài khoản cũ, hoặc đăng ký khi shop chưa bật SMTP): không đòi xác thực.
    emailVerified: { type: Boolean },
    phone: { type: String, trim: true, maxlength: 15, default: '' },
    // Sổ địa chỉ giao hàng (tối đa MAX_ADDRESSES), tối đa 1 địa chỉ isDefault
    addresses: {
      type: [savedAddressSchema],
      default: [],
      validate: [(v) => v.length <= MAX_ADDRESSES, `Tối đa ${MAX_ADDRESSES} địa chỉ`],
    },
    // Admin khóa tài khoản: không đăng nhập được, mọi phiên bị thu hồi, mọi request bị từ chối
    isLocked: { type: Boolean, default: false },
    lockedAt: { type: Date, default: null },
    lockReason: { type: String, trim: true, maxlength: 300, default: '' },
    // Thời điểm đổi mật khẩu gần nhất. Access token cấp trước thời điểm này bị từ chối.
    passwordChangedAt: { type: Date, select: false },
    // Từ khóa tìm kiếm cho trang admin (tên bỏ dấu, email, SĐT), tự tính lại khi đổi tên / email / SĐT
    searchKeywords: { type: [String], default: undefined, select: false },
  },
  { timestamps: true }
);

// Trang admin người dùng: mới nhất trước, lọc trạng thái / vai trò, tìm theo từ khóa
userSchema.index({ createdAt: -1, _id: -1 });
userSchema.index({ isLocked: 1, createdAt: -1 });
userSchema.index({ role: 1, createdAt: -1 });
userSchema.index({ searchKeywords: 1 });

// pre('validate') chạy cả với create / save / insertMany
userSchema.pre('validate', function () {
  if (this.isNew || this.isModified('name') || this.isModified('email') || this.isModified('phone')) {
    this.searchKeywords = userSearchKeywords(this);
  }
});

userSchema.pre('save', async function () {
  if (!this.isModified('password')) return;
  this.password = await bcrypt.hash(this.password, SALT_ROUNDS);
  if (!this.isNew) this.passwordChangedAt = new Date();
});

// JWT ghi iat theo giây -> so sánh ở độ chính xác giây.
// Token cấp CÙNG giây với lúc đổi mật khẩu vẫn hợp lệ (để phiên mới cấp ngay sau đó dùng được).
userSchema.methods.changedPasswordAfter = function (jwtIat) {
  if (!this.passwordChangedAt) return false;
  return Math.floor(this.passwordChangedAt.getTime() / 1000) > jwtIat;
};

userSchema.methods.matchPassword = function (plain) {
  return bcrypt.compare(plain, this.password);
};

// Không bao giờ trả password ra ngoài, kể cả khi đã select('+password')
userSchema.set('toJSON', {
  transform(doc, ret) {
    delete ret.password;
    delete ret.passwordChangedAt;
    delete ret.searchKeywords;
    delete ret.__v;
    return ret;
  },
});

export default mongoose.models.User || mongoose.model('User', userSchema);

import mongoose from 'mongoose';

// Mỗi document = 1 refresh token đã cấp (1 lần đăng nhập / 1 lần xoay vòng).
const refreshTokenSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    tokenHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true },
    // Đã bị thu hồi (do xoay vòng, đăng xuất, hoặc phát hiện dùng lại)
    revokedAt: { type: Date, default: null },
    // rotated: bị thay bằng token mới; logout: người dùng đăng xuất;
    // password_change: đổi mật khẩu; reuse: thu hồi vì phát hiện token bị đánh cắp;
    // locked: admin khóa tài khoản
    revokedReason: {
      type: String,
      enum: ['rotated', 'logout', 'password_change', 'reuse', 'locked', null],
      default: null,
    },
    // Hash của token mới thay thế nó khi xoay vòng (để truy vết)
    replacedByHash: { type: String, default: null },
    userAgent: { type: String, default: '' },
    ip: { type: String, default: '' },
  },
  { timestamps: true }
);

// MongoDB tự xóa document khi tới expiresAt -> collection không phình mãi
refreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.models.RefreshToken || mongoose.model('RefreshToken', refreshTokenSchema);

import mongoose from 'mongoose';

// Token dùng một lần gửi qua email. DB chỉ lưu hash: lộ DB cũng không dựng lại được link.
// Dùng xong là xóa document.
const emailTokenSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: { type: String, enum: ['reset_password', 'verify_email'], required: true },
    // Email lúc gửi: tài khoản đổi sang email khác thì link cũ không còn dùng được
    email: { type: String, required: true },
    tokenHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true }
);

// MongoDB tự xóa token hết hạn
emailTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.models.EmailToken || mongoose.model('EmailToken', emailTokenSchema);

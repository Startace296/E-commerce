// Nâng quyền 1 user đã đăng ký lên admin (hoặc hạ về user).
// Dùng: npm run make-admin -- <email>            -> admin
//       npm run make-admin -- <email> --revoke   -> user
import { connectDB, disconnectDB } from '../src/config/db.js';
import User from '../src/models/auth/User.js';

const [email, flag] = process.argv.slice(2);
if (!email) {
  console.error('Thiếu email. Ví dụ: npm run make-admin -- admin@shop.com');
  process.exit(1);
}

const role = flag === '--revoke' ? 'user' : 'admin';

try {
  await connectDB();
  const user = await User.findOneAndUpdate(
    { email: email.trim().toLowerCase() },
    { role },
    { returnDocument: 'after' }
  );
  if (!user) {
    console.error(`Không tìm thấy user: ${email}`);
    process.exitCode = 1;
  } else {
    console.log(`OK: ${user.email} -> ${user.role}`);
  }
} finally {
  await disconnectDB();
}

// Dọn ảnh mồ côi trên Cloudinary bằng tay (ngoài job định kỳ trong server).
// Dùng: npm run cleanup:images                 -> xóa ảnh mồ côi đã upload quá IMAGE_CLEANUP_MIN_AGE_HOURS
//       npm run cleanup:images -- --dry-run     -> chỉ liệt kê, không xóa
//       npm run cleanup:images -- --force       -> bỏ qua ngưỡng an toàn (định xóa quá nửa thư mục)
//       npm run cleanup:images -- --min-age=0   -> xóa cả ảnh vừa upload (cẩn thận: form đang mở)
import { connectDB, disconnectDB } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import { cleanupOrphanImages } from '../src/services/media/imageCleanup.service.js';
import { formatCleanupResult } from '../src/jobs/imageCleanup.job.js';

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const force = args.includes('--force');
const minAgeArg = args.find((a) => a.startsWith('--min-age='));
const minAgeHours = minAgeArg ? Number(minAgeArg.split('=')[1]) : env.imageCleanup.minAgeHours;

if (!Number.isFinite(minAgeHours) || minAgeHours < 0) {
  console.error('--min-age phải là số giờ >= 0');
  process.exit(1);
}

try {
  await connectDB();
  console.log(`Thư mục Cloudinary: ${env.cloudinary.folder}, bỏ qua ảnh mới hơn ${minAgeHours} giờ`);
  const result = await cleanupOrphanImages({ dryRun, force, minAgeHours });
  const list = dryRun ? result.orphans.map((img) => img.publicId) : result.deleted;
  list.forEach((id) => console.log(`  ${dryRun ? 'sẽ xóa' : 'đã xóa'} ${id}`));
  result.failed.forEach((id) => console.log(`  LỖI ${id}`));
  console.log(`${dryRun ? 'Chạy thử' : 'OK'}: ${formatCleanupResult(result)}`);
  if (result.failed.length) process.exitCode = 1;
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
} finally {
  await disconnectDB();
}

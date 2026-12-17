import { env } from '../config/env.js';
import { logger as appLogger } from '../utils/logger.js';
import { reportError } from '../utils/monitoring.js';
import { isCloudinaryEnabled } from '../services/media/cloudinary.service.js';
import { cleanupOrphanImages } from '../services/media/imageCleanup.service.js';

const HOUR = 3600 * 1000;

export function formatCleanupResult(r) {
  if (r.dryRun) {
    return `${r.scanned} ảnh, ${r.orphans.length} ảnh mồ côi sẽ bị xóa, ${r.tooNew} ảnh mồ côi còn mới (bỏ qua)`;
  }
  const failed = r.failed.length ? `, lỗi ${r.failed.length}` : '';
  return `${r.scanned} ảnh, đã xóa ${r.deleted.length} ảnh mồ côi${failed}, ${r.tooNew} ảnh mồ côi còn mới (bỏ qua)`;
}

/**
 * Chạy dọn ảnh mồ côi định kỳ trong process của server.
 * Lần đầu chạy sau 1 chu kỳ (không chạy lúc khởi động: tránh chạy lại mỗi lần nodemon restart).
 * Chạy nhiều instance cùng lúc vẫn an toàn: xóa ảnh đã xóa thì Cloudinary trả "not found".
 *
 * @returns {{ stop: () => void, runOnce: () => Promise<object|null> } | null} null nếu không bật
 */
export function startImageCleanupJob({
  intervalHours = env.imageCleanup.intervalHours,
  logger = appLogger,
} = {}) {
  if (!intervalHours || !isCloudinaryEnabled()) return null;

  let running = false;
  const runOnce = async () => {
    // Lần chạy trước chưa xong (Cloudinary chậm) -> bỏ qua lần này, không chạy chồng
    if (running) return null;
    running = true;
    try {
      const result = await cleanupOrphanImages();
      logger.info({ area: 'image-cleanup' }, `Dọn ảnh: ${formatCleanupResult(result)}`);
      return result;
    } catch (err) {
      // Lỗi không được làm sập server; lần sau thử lại
      reportError(err, 'Job dọn ảnh thất bại', { area: 'image-cleanup' }, { log: logger });
      return null;
    } finally {
      running = false;
    }
  };

  const timer = setInterval(runOnce, intervalHours * HOUR);
  timer.unref(); // không giữ process sống chỉ vì job này
  return { stop: () => clearInterval(timer), runOnce };
}

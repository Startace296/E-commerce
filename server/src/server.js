import app from './app.js';
import { env } from './config/env.js';
import { logger } from './utils/logger.js';
import { flushMonitoring, initMonitoring, reportError } from './utils/monitoring.js';
import { connectDB, disconnectDB } from './config/db.js';
import { startImageCleanupJob } from './jobs/imageCleanup.job.js';
import { startOrderAutoCancelJob } from './jobs/orderAutoCancel.job.js';
import { warmUpAi } from './services/ai/warmup.js';
import { backfillUserSearchKeywords } from './services/admin/adminUser.service.js';

// Lỗi không ai bắt (gồm cả promise bị từ chối): ghi lại rồi tắt, để Docker / PM2 chạy lại server.
// Chạy tiếp sau lỗi loại này dễ làm sai dữ liệu.
process.on('uncaughtException', async (err) => {
  reportError(err, 'Server dừng vì lỗi không được xử lý', { area: 'process' }, { level: 'fatal' });
  await flushMonitoring().catch(() => {});
  process.exit(1);
});

async function start() {
  try {
    const monitoring = await initMonitoring({ dsn: env.sentryDsn, environment: env.nodeEnv });
    if (!monitoring && env.nodeEnv === 'production') logger.warn('Chưa đặt SENTRY_DSN: lỗi chỉ có trong log, không ai được báo');
    await connectDB();
    const server = app.listen(env.port, () =>
      logger.info({ port: env.port, env: env.nodeEnv }, `Server chạy tại http://localhost:${env.port}`)
    );
    // Chạy nền, không chặn khởi động; lần sau không còn gì để làm
    backfillUserSearchKeywords()
      .then((n) => n && logger.info({ users: n }, 'Đã tạo từ khóa tìm kiếm cho người dùng'))
      .catch((err) => reportError(err, 'Tạo từ khóa tìm kiếm người dùng thất bại', { area: 'startup' }));
    // Nạp sẵn model AI ở nền (có thể mất khoảng 1 phút), không chặn khởi động
    warmUpAi().then((r) => {
      if (r?.ok) logger.info({ ms: r.durationMs }, 'Trợ lý AI đã sẵn sàng');
      else if (r) logger.warn({ reason: r.reason }, 'Chưa khởi động được trợ lý AI');
    });
    const cleanupJob = startImageCleanupJob();
    if (cleanupJob) {
      logger.info(`Dọn ảnh mồ côi Cloudinary mỗi ${env.imageCleanup.intervalHours} giờ`);
    }
    const autoCancelJob = startOrderAutoCancelJob();
    if (autoCancelJob) {
      logger.info(`Tự hủy đơn chờ xác nhận quá ${env.orderAutoCancel.afterHours} giờ`);
    }

    const shutdown = async (signal) => {
      logger.info({ signal }, 'Đang tắt server');
      cleanupJob?.stop();
      autoCancelJob?.stop();
      server.close(async () => {
        await disconnectDB();
        await flushMonitoring();
        process.exit(0);
      });
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  } catch (err) {
    reportError(err, 'Không khởi động được server', { area: 'startup' }, { level: 'fatal' });
    await flushMonitoring().catch(() => {});
    process.exit(1);
  }
}

start();

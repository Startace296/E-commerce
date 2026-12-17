import app from './app.js';
import { env } from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';
import { startImageCleanupJob } from './jobs/imageCleanup.job.js';
import { startOrderAutoCancelJob } from './jobs/orderAutoCancel.job.js';
import { warmUpAi } from './services/ai/warmup.js';
import { backfillUserSearchKeywords } from './services/admin/adminUser.service.js';

async function start() {
  try {
    await connectDB();
    const server = app.listen(env.port, () =>
      console.log(`Server running at http://localhost:${env.port} (${env.nodeEnv})`)
    );
    // Chạy nền, không chặn khởi động; lần sau không còn gì để làm
    backfillUserSearchKeywords()
      .then((n) => n && console.log(`Đã tạo từ khóa tìm kiếm cho ${n} người dùng`))
      .catch((err) => console.error('Tạo từ khóa tìm kiếm người dùng thất bại:', err.message));
    // Nạp sẵn model AI ở nền (có thể mất khoảng 1 phút), không chặn khởi động
    warmUpAi().then((r) => {
      if (r?.ok) console.log(`Trợ lý AI đã sẵn sàng (${Math.round(r.durationMs / 1000)} giây)`);
      else if (r) console.warn(`Chưa khởi động được trợ lý AI: ${r.reason}`);
    });
    const cleanupJob = startImageCleanupJob();
    if (cleanupJob) {
      console.log(`Dọn ảnh mồ côi Cloudinary mỗi ${env.imageCleanup.intervalHours} giờ`);
    }
    const autoCancelJob = startOrderAutoCancelJob();
    if (autoCancelJob) {
      console.log(`Tự hủy đơn chờ xác nhận quá ${env.orderAutoCancel.afterHours} giờ`);
    }

    const shutdown = async (signal) => {
      console.log(`${signal} received, shutting down...`);
      cleanupJob?.stop();
      autoCancelJob?.stop();
      server.close(async () => {
        await disconnectDB();
        process.exit(0);
      });
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  } catch (err) {
    console.error('Failed to start server:', err.message);
    process.exit(1);
  }
}

start();

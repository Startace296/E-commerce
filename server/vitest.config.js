import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.js'],
    setupFiles: ['tests/setup.js'],
    // Mỗi file test dùng 1 MongoDB in-memory riêng; chạy tuần tự để tránh tải binary song song
    fileParallelism: false,
    testTimeout: 20000,
    hookTimeout: 120000,
    env: {
      NODE_ENV: 'test',
      // Không gửi lỗi của test lên Sentry thật
      SENTRY_DSN: '',
      LOG_LEVEL: 'silent',
      JWT_SECRET: 'test_secret_for_vitest_only_0123456789abcdef',
      ACCESS_TOKEN_EXPIRES_IN: '15m',
      REFRESH_TOKEN_DAYS: '7',
      // Giá trị giả để env.js không báo thiếu; kết nối thật do tests/setup.js quản lý
      MONGO_URI: 'mongodb://127.0.0.1:1/unused',
      // Ghim cấu hình Cloudinary: dotenv không ghi đè biến đã có, nên server/.env của máy
      // (vd. CLOUDINARY_FOLDER=cosmetics-shop-dev, key thật) không lọt vào test.
      // Test dùng thư mục mặc định và không bao giờ gọi Cloudinary thật.
      CLOUDINARY_CLOUD_NAME: '',
      CLOUDINARY_API_KEY: '',
      CLOUDINARY_API_SECRET: '',
      CLOUDINARY_FOLDER: 'cosmetics-shop',
      IMAGE_CLEANUP_INTERVAL_HOURS: '24',
      IMAGE_CLEANUP_MIN_AGE_HOURS: '24',
      // Không gọi sang trang khách thật khi chạy test
      STOREFRONT_URL: '',
      REVALIDATE_SECRET: '',
      // Không gửi email thật, không bật job tự hủy đơn khi test
      SMTP_HOST: '',
      ORDER_AUTO_CANCEL_HOURS: '72',
      MONGO_TRANSACTIONS: 'auto',
      // MoMo tắt mặc định; test thanh toán tự bật bằng khóa giả và giả lập fetch
      MOMO_PARTNER_CODE: '',
      MOMO_ACCESS_KEY: '',
      MOMO_SECRET_KEY: '',
      MOMO_ENDPOINT: 'https://test-payment.momo.vn',
      MOMO_IPN_URL: '',
      PAYMENT_TIMEOUT_MINUTES: '30',
      PUBLIC_SITE_URL: 'http://localhost:3000',
      // Trợ lý AI tắt mặc định; test tự bật mock/ollama và giả lập fetch, không gọi Ollama thật
      AI_PROVIDER: '',
      OLLAMA_URL: 'http://localhost:11434',
      OLLAMA_MODEL: 'qwen2.5:3b',
      OLLAMA_NUM_CTX: '8192',
      OLLAMA_KEEP_ALIVE: '30m',
      AI_TIMEOUT_SECONDS: '120',
      AI_MAX_CONCURRENT: '2',
    },
  },
});

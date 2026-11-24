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
      JWT_SECRET: 'test_secret_for_vitest_only_0123456789abcdef',
      ACCESS_TOKEN_EXPIRES_IN: '15m',
      REFRESH_TOKEN_DAYS: '7',
      // Giá trị giả để env.js không báo thiếu; kết nối thật do tests/setup.js quản lý
      MONGO_URI: 'mongodb://127.0.0.1:1/unused',
    },
  },
});

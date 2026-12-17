import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

export default defineConfig({
  plugins: [react()],
  // Dự án viết JSX trong file .js (theo convention của Next) -> bật JSX cho .js
  oxc: {
    include: /\.(js|jsx)$/,
    exclude: /node_modules/,
    lang: "jsx",
    jsx: { runtime: "automatic" },
  },
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "jsdom",
    include: ["tests/**/*.test.{js,jsx}"],
    setupFiles: ["./tests/setup.js"],
    // Mặc định 5 giây không đủ cho test gõ form dài khi máy chậm (CI)
    testTimeout: 20000,
  },
});

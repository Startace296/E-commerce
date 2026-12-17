import "@testing-library/jest-dom/vitest";
import { afterEach, vi } from "vitest";
import { cleanup, configure } from "@testing-library/react";
import { useAuthStore } from "@/store/authStore";

// findBy / waitFor mặc định chỉ chờ 1 giây, dễ trượt ngẫu nhiên khi máy chậm (CI)
configure({ asyncUtilTimeout: 5000 });

// next.config.mjs (images.loaderFile) không được đọc khi chạy Vitest. Truyền cùng loader qua
// prop `loader` -> next/image thật chạy đúng nhánh "custom loader" như khi build.
vi.mock("next/image", async (importOriginal) => {
  const { default: Image } = await importOriginal();
  const { default: imageLoader } = await import("@/lib/imageLoader");
  const { createElement } = await import("react");
  return { default: (props) => createElement(Image, { loader: imageLoader, ...props }) };
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  useAuthStore.setState({ user: null, status: "loading" });
  vi.clearAllMocks();
});

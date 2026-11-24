import "@testing-library/jest-dom/vitest";
import { afterEach, vi } from "vitest";
import { cleanup } from "@testing-library/react";
import { useAuthStore } from "@/store/authStore";

afterEach(() => {
  cleanup();
  localStorage.clear();
  useAuthStore.setState({ user: null, status: "loading" });
  vi.clearAllMocks();
});

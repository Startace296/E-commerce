import { vi } from "vitest";

// Trạng thái router giả dùng chung cho các test, sửa trực tiếp trong từng test
export const nav = {
  router: { push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), back: vi.fn(), prefetch: vi.fn() },
  pathname: "/",
  searchParams: new URLSearchParams(),
};

export function resetNav({ pathname = "/", search = "" } = {}) {
  nav.pathname = pathname;
  nav.searchParams = new URLSearchParams(search);
}

export const navigationMock = () => ({
  useRouter: () => nav.router,
  usePathname: () => nav.pathname,
  useSearchParams: () => nav.searchParams,
});

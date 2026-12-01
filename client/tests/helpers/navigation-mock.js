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

// useSearchParams "sống" theo URL thật của jsdom: history.pushState / replaceState / Back báo cho
// component render lại, giống cách Next.js đồng bộ native history API với useSearchParams.
const urlListeners = new Set();
let historyPatched = false;
function patchHistory() {
  if (historyPatched) return;
  historyPatched = true;
  for (const method of ["pushState", "replaceState"]) {
    const original = window.history[method].bind(window.history);
    window.history[method] = (...args) => {
      original(...args);
      urlListeners.forEach((l) => l());
    };
  }
  window.addEventListener("popstate", () => urlListeners.forEach((l) => l()));
}

export async function liveSearchParamsHook() {
  const { useMemo, useSyncExternalStore } = await import("react");
  patchHistory();
  const subscribe = (l) => {
    urlListeners.add(l);
    return () => urlListeners.delete(l);
  };
  return function useLiveSearchParams() {
    const search = useSyncExternalStore(subscribe, () => window.location.search);
    return useMemo(() => new URLSearchParams(search), [search]);
  };
}

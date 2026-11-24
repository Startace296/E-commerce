// Chỉ cho phép redirect về đường dẫn nội bộ ("/..."), chặn open-redirect
// kiểu "//evil.com", "https://evil.com" hay "javascript:..." qua ?redirect=
export function safeRedirect(target, fallback = "/") {
  if (typeof target !== "string" || !target.startsWith("/")) return fallback;
  if (target.startsWith("//") || target.startsWith("/\\")) return fallback;
  return target;
}

export function loginUrl(currentPath) {
  if (!currentPath || currentPath === "/") return "/login";
  return `/login?redirect=${encodeURIComponent(currentPath)}`;
}

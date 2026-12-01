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

// Trang đích sau khi đăng nhập:
// - có ?redirect= hợp lệ (vd. bị chặn ở /admin/products rồi đăng nhập) -> quay lại đúng trang đó
// - không có: admin vào thẳng trang quản trị, user thường về trang chủ
export function afterLoginPath(target, role) {
  const safe = safeRedirect(target, null);
  if (safe) return safe;
  return role === "admin" ? "/admin" : "/";
}

// Trang thanh toán MoMo: chỉ chuyển tới https://*.momo.vn (payUrl do server trả về, vẫn kiểm tra
// để một lỗi ở server không biến thành chuyển khách sang trang lạ)
export function isPaymentUrl(url) {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && (u.hostname === "momo.vn" || u.hostname.endsWith(".momo.vn"));
  } catch {
    return false;
  }
}

export function goToPayment(url) {
  if (!isPaymentUrl(url)) return false;
  window.location.assign(url);
  return true;
}

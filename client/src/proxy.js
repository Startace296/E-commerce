import { NextResponse } from "next/server";

// Tên cookie phải khớp với server/src/utils/authCookie.js.
// Kiểm tra REFRESH token (sống 7 ngày) chứ không phải access token (15 phút):
// access hết hạn trong khi phiên còn hiệu lực là chuyện bình thường, client sẽ tự refresh.
const REFRESH_COOKIE = "refreshToken";

// Chặn ngay từ server (trước khi render) các trang cần đăng nhập khi KHÔNG có cookie.
// Proxy chỉ kiểm tra cookie có tồn tại hay không, không xác thực token;
// việc xác thực thật do Express làm (protect cho access token, /auth/refresh cho refresh token).
export function proxy(request) {
  if (request.cookies.has(REFRESH_COOKIE)) return NextResponse.next();

  const { pathname, search } = request.nextUrl;
  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.search = `?redirect=${encodeURIComponent(pathname + search)}`;
  return NextResponse.redirect(url);
}

// Danh sách trang cần đăng nhập. Thêm route mới cần bảo vệ vào đây.
// /cart KHÔNG cần đăng nhập (khách chưa đăng nhập có giỏ ở trình duyệt); thanh toán thì cần.
// Quyền admin không kiểm tra ở đây (proxy không đọc token): AuthGuard adminOnly + API lo.
export const config = {
  // /checkout/momo-return mở được khi chưa đăng nhập: kết quả MoMo được server xác thực bằng chữ ký
  matcher: ["/profile/:path*", "/admin/:path*", "/checkout", "/checkout/((?!momo-return).*)", "/orders/:path*"],
};

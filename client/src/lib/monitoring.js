// Theo dõi lỗi phía web bằng Sentry. Không đặt NEXT_PUBLIC_SENTRY_DSN thì tắt, thư viện không được tải.
// NEXT_PUBLIC_*: Next ghi cứng vào code lúc build, đổi giá trị thì phải build lại.
export const SENTRY_DSN = process.env.NEXT_PUBLIC_SENTRY_DSN || "";

const stripQuery = (url) => (typeof url === "string" ? url.split(/[?#]/)[0] : url);

/**
 * Bỏ dữ liệu riêng tư trước khi gửi: link trong email có ?token=..., trang MoMo quay về có mã
 * giao dịch; body, cookie, header có thể chứa thông tin khách.
 */
export function scrubEvent(event) {
  if (event.request) event.request = { method: event.request.method, url: stripQuery(event.request.url) };
  if (event.user) event.user = undefined;
  delete event.server_name;
  // Lỗi lúc render ở server: Sentry để đường dẫn (kèm tham số) ở đây
  const next = event.contexts?.nextjs;
  if (next?.request_path) next.request_path = stripQuery(next.request_path);
  return event;
}

export function scrubBreadcrumb(crumb) {
  // Chữ khách gõ / bấm và console không cần cho việc tìm lỗi
  if (crumb.category === "console" || crumb.category?.startsWith("ui.")) return null;
  const { data } = crumb;
  if (!data) return crumb;
  const cleaned = { ...data };
  for (const key of ["url", "from", "to"]) if (key in cleaned) cleaned[key] = stripQuery(cleaned[key]);
  return { ...crumb, data: cleaned };
}

export const sentryOptions = {
  dsn: SENTRY_DSN,
  environment: process.env.NODE_ENV,
  // Chỉ bắt lỗi, không đo hiệu năng
  beforeSend: scrubEvent,
  beforeBreadcrumb: scrubBreadcrumb,
};

/**
 * Báo lỗi do error boundary (error.js, global-error.js) bắt được.
 * Lỗi có `digest` xảy ra ở server: instrumentation.js đã báo rồi, không gửi lần hai.
 */
export async function reportBoundaryError(error) {
  if (!process.env.NEXT_PUBLIC_SENTRY_DSN || error?.digest) return;
  try {
    const Sentry = await import("@sentry/nextjs");
    Sentry.captureException(error);
  } catch {
    // Không tải được thư viện (mất mạng...): bỏ qua, không làm hỏng trang báo lỗi
  }
}

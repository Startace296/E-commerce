import { logger, requestContext } from './logger.js';

// Báo lỗi cho người vận hành: luôn ghi log, và gửi Sentry nếu có SENTRY_DSN.

const THROTTLE_MS = 10 * 60 * 1000;
const lastSent = new Map(); // throttleKey -> thời điểm gửi Sentry gần nhất
let sentry = null;

/** Chỉ giữ phần cần để tìm lỗi: không gửi body, cookie, header, tham số URL, thông tin khách sang Sentry */
export function scrubEvent(event) {
  if (event.request) {
    const { method, url } = event.request;
    event.request = { method, url: url?.split('?')[0] };
  }
  if (event.user) event.user = event.user.id ? { id: event.user.id } : undefined;
  delete event.server_name;
  return event;
}

/** Gọi một lần khi khởi động. Không có DSN thì không nạp thư viện Sentry. */
export async function initMonitoring({ dsn, environment }) {
  if (!dsn) return false;
  const Sentry = await import('@sentry/node');
  Sentry.init({
    dsn,
    environment,
    // Chỉ bắt lỗi. Không dùng bộ tích hợp mặc định: chúng đọc cả nội dung request (mật khẩu, địa chỉ)
    defaultIntegrations: false,
    integrations: [Sentry.linkedErrorsIntegration(), Sentry.contextLinesIntegration(), Sentry.nodeContextIntegration()],
    beforeSend: scrubEvent,
  });
  sentry = Sentry;
  return true;
}

/**
 * @param {unknown} err
 * @param {string} message mô tả việc đang làm khi lỗi xảy ra
 * @param {object} [context] dữ liệu kèm theo (orderNumber, area...). `area` thành tag để lọc trên Sentry.
 * @param {{ throttleKey?: string, level?: 'error' | 'fatal', log?: object }} [options]
 *   throttleKey: lỗi dễ lặp dồn dập (MoMo sập, SMTP sai): Sentry nhận tối đa 1 lần / 10 phút, log vẫn ghi đủ
 */
export function reportError(err, message, context = {}, { throttleKey, level = 'error', log = logger } = {}) {
  const error = err instanceof Error ? err : new Error(String(err));
  log[level]({ ...context, err: error }, message);
  if (!sentry) return;
  if (throttleKey) {
    const now = Date.now();
    if (now - (lastSent.get(throttleKey) ?? -Infinity) < THROTTLE_MS) return;
    lastSent.set(throttleKey, now);
  }
  const { area, ...extra } = context;
  const requestId = requestContext.getStore()?.requestId;
  sentry.captureException(error, {
    level,
    tags: { ...(area && { area }), ...(requestId && { requestId }) },
    extra: { ...extra, message },
  });
}

/** Chờ gửi nốt lỗi trước khi tắt process */
export async function flushMonitoring(timeoutMs = 2000) {
  await sentry?.flush(timeoutMs);
}

/** Dùng trong test: thay Sentry bằng bản giả và xóa bộ đếm throttle */
export function setSentryForTest(fake) {
  sentry = fake;
  lastSent.clear();
}

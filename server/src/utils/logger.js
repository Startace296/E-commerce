import { AsyncLocalStorage } from 'node:async_hooks';
import pino from 'pino';

// Log có cấu trúc. Production: mỗi dòng một JSON ra stdout (Docker / PM2 / hosting tự thu gom).
// Development: pino-pretty in dễ đọc. Test: tắt.
// Cách dùng: logger.info({ orderNumber }, 'câu mô tả'). Dữ liệu để riêng trong object để lọc được.
// Lỗi cần người xử lý thì dùng reportError (utils/monitoring.js): vừa ghi log vừa gửi Sentry.

// Đọc thẳng process.env (không qua config/env.js) để vẫn ghi được log khi cấu hình sai
const nodeEnv = process.env.NODE_ENV || 'development';

/** Thông tin của request đang xử lý ({ requestId }): tự gắn vào mọi dòng log bên trong request */
export const requestContext = new AsyncLocalStorage();

// Không ghi các giá trị này dù lỡ đưa vào log
const SECRET_KEYS = ['password', 'currentPassword', 'newPassword', 'token', 'accessToken', 'refreshToken', 'signature', 'secretKey', 'authorization', 'cookie'];

/**
 * Chỉ giữ các trường an toàn của lỗi. Mặc định pino chép mọi thuộc tính, mà lỗi Mongoose / MongoDB
 * kèm cả dữ liệu khách nhập (email, địa chỉ...).
 */
export function serializeError(err) {
  if (!(err instanceof Error)) return err;
  return {
    type: err.name,
    message: err.message,
    stack: err.stack,
    ...(err.code !== undefined && { code: err.code }),
    ...(err.statusCode !== undefined && { statusCode: err.statusCode }),
    ...(err.cause instanceof Error && { cause: serializeError(err.cause) }),
  };
}

export function createLogger(options = {}, stream) {
  return pino(
    {
      level: process.env.LOG_LEVEL || (nodeEnv === 'test' ? 'silent' : nodeEnv === 'development' ? 'debug' : 'info'),
      base: undefined, // bỏ pid, hostname
      timestamp: pino.stdTimeFunctions.isoTime,
      formatters: { level: (label) => ({ level: label }) },
      serializers: { err: serializeError },
      redact: { paths: SECRET_KEYS.flatMap((k) => [k, `*.${k}`]), censor: '[ẩn]' },
      // Phải trả bản sao: pino ghi thêm dữ liệu của dòng log vào chính object này
      mixin: () => ({ ...requestContext.getStore() }),
      ...options,
    },
    stream
  );
}

async function prettyStream() {
  if (nodeEnv !== 'development') return undefined;
  try {
    const { default: pretty } = await import('pino-pretty');
    return pretty({ sync: true, translateTime: 'SYS:HH:MM:ss', singleLine: true });
  } catch {
    return undefined; // cài bằng --omit=dev mà quên NODE_ENV=production: ghi JSON
  }
}

export const logger = createLogger({}, await prettyStream());

/** nguyenvana@gmail.com -> n***@gmail.com */
export function maskEmail(email) {
  const [name, domain] = String(email ?? '').split('@');
  return domain ? `${name.slice(0, 1)}***@${domain}` : '***';
}

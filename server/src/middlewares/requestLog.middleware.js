import crypto from 'node:crypto';
import { logger, requestContext } from '../utils/logger.js';

// Ghi một dòng log cho mỗi request, kèm mã request (trả về ở header X-Request-Id).
// Không ghi body, header và tham số URL (có thể chứa email, số điện thoại khi admin tìm kiếm).

const levelOf = (status, aborted) => {
  if (status >= 500) return 'error';
  // 401 là bình thường: khách chưa đăng nhập mở trang, hoặc access token hết hạn rồi tự làm mới
  if ((status >= 400 && status !== 401) || aborted) return 'warn';
  return 'info';
};

export function createRequestLog(log = logger) {
  return function requestLog(req, res, next) {
    const requestId = crypto.randomUUID();
    const started = performance.now();
    req.id = requestId;
    res.setHeader('X-Request-Id', requestId);

    res.on('close', () => {
      const path = req.originalUrl.split('?')[0];
      const status = res.statusCode;
      // Giám sát gọi /api/health liên tục: chỉ ghi khi có vấn đề
      if (path === '/api/health' && status < 400) return;
      const aborted = !res.writableFinished;
      log[levelOf(status, aborted)](
        {
          requestId, // sự kiện close có thể chạy ngoài requestContext
          method: req.method,
          path,
          status,
          ms: Math.round(performance.now() - started),
          ip: req.ip,
          ...(req.user && { userId: String(req.user._id) }),
          ...(aborted && { aborted }),
          // Lý do từ chối (vd. "Chữ ký MoMo không hợp lệ"), do errorHandler đặt
          ...(res.locals.errorMessage && { reason: res.locals.errorMessage }),
        },
        'request'
      );
    });

    requestContext.run({ requestId }, next);
  };
}

export const requestLog = createRequestLog();

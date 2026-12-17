import { afterEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { createLogger, logger, maskEmail, requestContext } from '../src/utils/logger.js';
import { initMonitoring, reportError, scrubEvent, setSentryForTest } from '../src/utils/monitoring.js';
import { createRequestLog } from '../src/middlewares/requestLog.middleware.js';
import { errorHandler } from '../src/middlewares/error.middleware.js';
import AppError from '../src/utils/AppError.js';

// Logger thật ghi vào mảng, để kiểm tra đúng nội dung sẽ ra stdout
function memoryLogger() {
  const lines = [];
  const log = createLogger({ level: 'debug' }, { write: (s) => lines.push(JSON.parse(s)) });
  return { log, lines };
}

afterEach(() => {
  setSentryForTest(null);
  vi.restoreAllMocks();
});

describe('logger', () => {
  it('che mật khẩu, token, cookie kể cả khi nằm trong object con', () => {
    const { log, lines } = memoryLogger();
    log.info({ password: 'bimat1', body: { refreshToken: 'bimat2', email: 'a@b.c' }, headers: { cookie: 'bimat3' } }, 'x');
    expect(JSON.stringify(lines)).not.toContain('bimat');
    expect(lines[0]).toMatchObject({ level: 'info', msg: 'x', body: { email: 'a@b.c' } });
  });

  it('lỗi: giữ message, stack, code, nguyên nhân; bỏ dữ liệu khách nhập', () => {
    const { log, lines } = memoryLogger();
    const err = Object.assign(new Error('hỏng', { cause: new Error('gốc') }), { code: 11000, keyValue: { email: 'khach@x.com' } });
    log.error({ err }, 'x');
    expect(lines[0].err).toMatchObject({ type: 'Error', message: 'hỏng', code: 11000, cause: { message: 'gốc' } });
    expect(lines[0].err.stack).toContain('logging.test.js');
    expect(JSON.stringify(lines)).not.toContain('khach@x.com');
  });

  it('tự gắn mã request vào log trong request', async () => {
    const { log, lines } = memoryLogger();
    await requestContext.run({ requestId: 'r1' }, async () => {
      await Promise.resolve();
      log.info({ orderNumber: 'DH1' }, 'trong');
      log.info('trong, dòng sau');
    });
    log.info('ngoài');
    expect(lines.map((l) => l.requestId)).toEqual(['r1', 'r1', undefined]);
    expect(lines[1]).not.toHaveProperty('orderNumber'); // dữ liệu dòng trước không dính sang dòng sau
  });

  it('maskEmail', () => {
    expect(maskEmail('nguyenvana@gmail.com')).toBe('n***@gmail.com');
    expect(maskEmail(undefined)).toBe('***');
  });
});

describe('requestLog', () => {
  function makeApp() {
    const { log, lines } = memoryLogger();
    const app = express();
    app.use(createRequestLog(log));
    app.get('/ok', (req, res) => res.json({ id: req.id }));
    app.get('/api/health', (req, res) => res.status(req.query.down ? 503 : 200).end());
    app.get('/tu-choi', () => {
      throw new AppError('Chữ ký MoMo không hợp lệ', 400);
    });
    app.get('/bug', () => {
      throw new Error('boom');
    });
    app.use(errorHandler);
    return { app, lines };
  }

  it('ghi method, đường dẫn (bỏ tham số), status, thời gian; trả X-Request-Id', async () => {
    const { app, lines } = makeApp();
    const res = await request(app).get('/ok?q=0901234567');
    await vi.waitFor(() => expect(lines).toHaveLength(1));
    expect(lines[0]).toMatchObject({ level: 'info', method: 'GET', path: '/ok', status: 200, ms: expect.any(Number) });
    expect(lines[0].requestId).toBe(res.headers['x-request-id']);
    expect(res.body.id).toBe(res.headers['x-request-id']);
    expect(JSON.stringify(lines)).not.toContain('0901234567');
  });

  it('4xx ghi warn kèm lý do; 5xx ghi error, khách nhận mã request', async () => {
    const { app, lines } = makeApp();
    vi.spyOn(logger, 'error').mockImplementation(() => {});
    await request(app).get('/tu-choi');
    const res = await request(app).get('/bug');
    await vi.waitFor(() => expect(lines).toHaveLength(2));
    expect(lines[0]).toMatchObject({ level: 'warn', status: 400, reason: 'Chữ ký MoMo không hợp lệ' });
    expect(lines[1]).toMatchObject({ level: 'error', status: 500, reason: 'boom' });
    expect(res.body.requestId).toBe(lines[1].requestId);
  });

  it('/api/health chỉ ghi khi có vấn đề', async () => {
    const { app, lines } = makeApp();
    await request(app).get('/api/health');
    await request(app).get('/api/health?down=1');
    await vi.waitFor(() => expect(lines).toHaveLength(1));
    expect(lines[0].status).toBe(503);
  });
});

describe('reportError', () => {
  it('chưa có DSN: không bật Sentry, vẫn ghi log', async () => {
    expect(await initMonitoring({ dsn: '' })).toBe(false);
    const log = { error: vi.fn() };
    reportError(new Error('x'), 'việc', { area: 'a' }, { log });
    expect(log.error).toHaveBeenCalledWith({ area: 'a', err: expect.any(Error) }, 'việc');
  });

  it('throttleKey: Sentry nhận 1 lần / 10 phút theo từng loại, log ghi đủ', () => {
    const sentry = { captureException: vi.fn() };
    setSentryForTest(sentry);
    const log = { error: vi.fn() };
    vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
    const send = (throttleKey) => reportError(new Error('x'), 'm', {}, { throttleKey, log });
    send('a');
    send('a');
    send('b');
    expect(sentry.captureException).toHaveBeenCalledTimes(2);
    Date.now.mockReturnValue(1_000_000 + 10 * 60 * 1000);
    send('a');
    expect(sentry.captureException).toHaveBeenCalledTimes(3);
    expect(log.error).toHaveBeenCalledTimes(4);
  });

  it('scrubEvent bỏ body, cookie, header, tham số URL, thông tin khách', () => {
    const event = scrubEvent({
      server_name: 'may-chu',
      request: { method: 'POST', url: 'https://shop.com/api/x?token=bimat', data: 'bimat', cookies: 'bimat', headers: { a: 'bimat' } },
      user: { id: '1', email: 'bimat@x.com' },
    });
    expect(event).toEqual({ request: { method: 'POST', url: 'https://shop.com/api/x' }, user: { id: '1' } });
  });
});

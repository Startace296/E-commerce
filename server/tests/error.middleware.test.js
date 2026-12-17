import { afterEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { errorHandler } from '../src/middlewares/error.middleware.js';
import AppError from '../src/utils/AppError.js';
import { logger } from '../src/utils/logger.js';

const app = express();
app.get('/app-error', () => {
  throw new AppError('Chưa cấu hình', 503);
});
app.get('/bug', () => {
  throw new Error('boom');
});
app.use(errorHandler);

afterEach(() => vi.unstubAllEnvs());

describe('errorHandler', () => {
  it('dev: lỗi bất ngờ 5xx kèm stack, AppError 5xx thì không', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.spyOn(logger, 'error').mockImplementation(() => {});
    const bug = await request(app).get('/bug');
    expect(bug.status).toBe(500);
    expect(bug.body.stack).toBeDefined();
    expect(logger.error).toHaveBeenCalledTimes(1);

    const appErr = await request(app).get('/app-error');
    expect(appErr.status).toBe(503);
    expect(appErr.body).toEqual({ message: 'Chưa cấu hình' });
    expect(logger.error).toHaveBeenCalledTimes(1);
  });

  it('production: lỗi 5xx bất ngờ ẩn thông báo gốc, AppError giữ thông báo', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.spyOn(logger, 'error').mockImplementation(() => {});
    const res = await request(app).get('/bug');
    expect(res.body).toEqual({ message: 'Internal Server Error' });
    expect((await request(app).get('/app-error')).body).toEqual({ message: 'Chưa cấu hình' });
  });
});

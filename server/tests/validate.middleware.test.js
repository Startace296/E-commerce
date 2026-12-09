import { describe, expect, it, vi } from 'vitest';
import { validate } from '../src/middlewares/validate.middleware.js';
import { validateLogin } from '../src/validators/auth/auth.validator.js';

describe('validate middleware', () => {
  it('hợp lệ -> thay req.body bằng dữ liệu đã làm sạch, gọi next()', () => {
    const req = { body: { email: '  A@Test.COM ', password: 'x', role: 'admin' } };
    const next = vi.fn();

    validate(validateLogin)(req, {}, next);

    expect(next).toHaveBeenCalledWith();
    expect(req.body).toEqual({ email: 'a@test.com', password: 'x' }); // field lạ bị bỏ
  });

  it('không hợp lệ -> next(AppError 400) kèm lỗi từng field, giữ nguyên req.body', () => {
    const req = { body: {} };
    const next = vi.fn();

    validate(validateLogin)(req, {}, next);

    const err = next.mock.calls[0][0];
    expect(err).toMatchObject({ statusCode: 400, message: 'Dữ liệu không hợp lệ' });
    expect(Object.keys(err.errors).sort()).toEqual(['email', 'password']);
    expect(req.body).toEqual({});
  });
});

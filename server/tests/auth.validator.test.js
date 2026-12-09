import { describe, expect, it } from 'vitest';
import { validateLogin, validateRegister } from '../src/validators/auth/auth.validator.js';

describe('validateRegister', () => {
  it('hợp lệ -> không lỗi, dữ liệu đã chuẩn hóa', () => {
    const { errors, data } = validateRegister({ name: '  An ', email: ' AN@X.COM ', password: 'secret1' });
    expect(errors).toEqual({});
    expect(data).toEqual({ name: 'An', email: 'an@x.com', password: 'secret1' });
  });

  it('body undefined không làm crash', () => {
    expect(Object.keys(validateRegister(undefined).errors)).toHaveLength(3);
  });

  it('họ tên quá 50 ký tự', () => {
    expect(validateRegister({ name: 'a'.repeat(51), email: 'a@b.co', password: 'secret1' }).errors.name).toBeDefined();
  });

  it('mật khẩu quá 72 byte (giới hạn bcrypt)', () => {
    const { errors } = validateRegister({ name: 'A', email: 'a@b.co', password: 'á'.repeat(40) });
    expect(errors.password).toBeDefined();
  });

  it('không trim mật khẩu', () => {
    expect(validateRegister({ name: 'A', email: 'a@b.co', password: ' secret ' }).data.password).toBe(' secret ');
  });
});

describe('validateLogin', () => {
  it('thiếu cả 2 field', () => {
    expect(Object.keys(validateLogin({}).errors).sort()).toEqual(['email', 'password']);
  });

  it('kiểu dữ liệu không phải string bị coi là rỗng', () => {
    const { errors } = validateLogin({ email: { $gt: '' }, password: ['x'] });
    expect(Object.keys(errors).sort()).toEqual(['email', 'password']);
  });
});

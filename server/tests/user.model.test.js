import { describe, expect, it } from 'vitest';
import User from '../src/models/auth/User.js';

describe('User model', () => {
  it('hash mật khẩu khi lưu và matchPassword hoạt động', async () => {
    const user = await User.create({ name: 'A', email: 'a@test.com', password: 'secret123' });
    const saved = await User.findById(user._id).select('+password');

    expect(saved.password).not.toBe('secret123');
    expect(saved.password).toMatch(/^\$2[aby]\$/);
    expect(await saved.matchPassword('secret123')).toBe(true);
    expect(await saved.matchPassword('wrong')).toBe(false);
  });

  it('không hash lại khi cập nhật field khác', async () => {
    const user = await User.create({ name: 'A', email: 'b@test.com', password: 'secret123' });
    const before = (await User.findById(user._id).select('+password')).password;

    const doc = await User.findById(user._id).select('+password');
    doc.name = 'B';
    await doc.save();

    const after = (await User.findById(user._id).select('+password')).password;
    expect(after).toBe(before);
  });

  it('mặc định role = user, email lowercase + trim', async () => {
    const user = await User.create({ name: 'A', email: '  MiXeD@Test.COM ', password: 'secret123' });
    expect(user.role).toBe('user');
    expect(user.email).toBe('mixed@test.com');
  });

  it('không select password mặc định và toJSON không chứa password', async () => {
    await User.create({ name: 'A', email: 'c@test.com', password: 'secret123' });
    const found = await User.findOne({ email: 'c@test.com' });
    expect(found.password).toBeUndefined();

    const withPw = await User.findOne({ email: 'c@test.com' }).select('+password');
    expect(withPw.toJSON().password).toBeUndefined();
  });

  it('từ chối role không hợp lệ', async () => {
    await expect(
      User.create({ name: 'A', email: 'd@test.com', password: 'secret123', role: 'superadmin' })
    ).rejects.toThrow(/role/);
  });

  it('email là unique', async () => {
    await User.create({ name: 'A', email: 'dup@test.com', password: 'secret123' });
    await expect(
      User.create({ name: 'B', email: 'dup@test.com', password: 'secret123' })
    ).rejects.toMatchObject({ code: 11000 });
  });
});

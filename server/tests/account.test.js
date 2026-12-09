import { describe, expect, it } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import User, { MAX_ADDRESSES } from '../src/models/auth/User.js';
import { normalizePhone, validateProfile } from '../src/validators/auth/account.validator.js';
import { ADDRESS, loginAs } from './shop.helpers.js';

describe('Hồ sơ', () => {
  it('sửa họ tên, số điện thoại (chuẩn hóa); không đổi được email / role', async () => {
    const me = await loginAs({ name: 'Tên cũ' });
    const res = await request(app)
      .patch('/api/account/profile')
      .set(me.auth)
      .send({ name: '  Trần Thị B ', phone: '+84 912.345.678', email: 'hack@x.com', role: 'admin' });
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ name: 'Trần Thị B', phone: '0912345678', email: me.user.email, role: 'user' });
    expect(res.body.user).not.toHaveProperty('password');
    // /auth/me trả thông tin mới
    expect((await request(app).get('/api/auth/me').set(me.auth)).body.user.name).toBe('Trần Thị B');
  });

  it('xóa số điện thoại được; sai -> 400; chưa đăng nhập -> 401', async () => {
    const me = await loginAs({ phone: '0912345678' });
    expect((await request(app).patch('/api/account/profile').set(me.auth).send({ name: 'A', phone: '' })).body.user.phone).toBe('');
    const bad = await request(app).patch('/api/account/profile').set(me.auth).send({ name: '', phone: '12345' });
    expect(bad.status).toBe(400);
    expect(Object.keys(bad.body.errors).sort()).toEqual(['name', 'phone']);
    expect((await request(app).patch('/api/account/profile').send({ name: 'A' })).status).toBe(401);
  });

  it('normalizePhone', () => {
    expect(normalizePhone('0912 345 678')).toBe('0912345678');
    expect(normalizePhone('+84-387-654-321')).toBe('0387654321');
    expect(normalizePhone('0212345678')).toBeNull(); // đầu số không phải di động
    expect(normalizePhone('091234567')).toBeNull();
    expect(validateProfile({ name: 'A', phone: { $ne: 1 } }).data.phone).toBe('');
  });
});

describe('Sổ địa chỉ', () => {
  const api = (me) => ({
    list: () => request(app).get('/api/account/addresses').set(me.auth),
    add: (b) => request(app).post('/api/account/addresses').set(me.auth).send(b),
    update: (id, b) => request(app).put(`/api/account/addresses/${id}`).set(me.auth).send(b),
    remove: (id) => request(app).delete(`/api/account/addresses/${id}`).set(me.auth),
    setDefault: (id) => request(app).patch(`/api/account/addresses/${id}/default`).set(me.auth),
  });

  it('địa chỉ đầu tiên tự là mặc định; thêm địa chỉ mặc định mới thì bỏ mặc định cũ; mặc định đứng đầu', async () => {
    const me = await loginAs();
    const a = await api(me).add({ ...ADDRESS, fullName: 'Nhà' });
    expect(a.status).toBe(201);
    expect(a.body.address.isDefault).toBe(true);

    await api(me).add({ ...ADDRESS, fullName: 'Công ty' });
    const c = await api(me).add({ ...ADDRESS, fullName: 'Nhà mẹ', isDefault: true });
    const list = c.body.addresses;
    expect(list.map((x) => [x.fullName, x.isDefault])).toEqual([
      ['Nhà mẹ', true],
      ['Nhà', false],
      ['Công ty', false],
    ]);
  });

  it('sửa, đặt mặc định, xóa (xóa địa chỉ mặc định thì địa chỉ khác thành mặc định)', async () => {
    const me = await loginAs();
    const home = (await api(me).add({ ...ADDRESS, fullName: 'Nhà' })).body.address;
    const work = (await api(me).add({ ...ADDRESS, fullName: 'Công ty' })).body.address;

    const updated = await api(me).update(work._id, { ...ADDRESS, fullName: 'Công ty mới', phone: '0987 654 321' });
    expect(updated.body.address).toMatchObject({ fullName: 'Công ty mới', phone: '0987654321', isDefault: false });

    let list = (await api(me).setDefault(work._id)).body.addresses;
    expect(list[0]).toMatchObject({ _id: work._id, isDefault: true });
    expect(list.filter((x) => x.isDefault)).toHaveLength(1);

    list = (await api(me).remove(work._id)).body.addresses;
    expect(list).toEqual([expect.objectContaining({ _id: home._id, isDefault: true })]);
  });

  it(`tối đa ${MAX_ADDRESSES} địa chỉ -> 409`, async () => {
    const me = await loginAs();
    await User.updateOne({ _id: me.user._id }, { addresses: Array.from({ length: MAX_ADDRESSES }, () => ADDRESS) });
    const res = await api(me).add(ADDRESS);
    expect(res.status).toBe(409);
  });

  it('dữ liệu sai -> 400 theo field', async () => {
    const me = await loginAs();
    const res = await api(me).add({ fullName: '', phone: 'abc', province: 'x'.repeat(101) });
    expect(res.status).toBe(400);
    expect(Object.keys(res.body.errors).sort()).toEqual(['district', 'fullName', 'phone', 'province', 'street', 'ward']);
  });

  it('không sửa / xóa được địa chỉ của người khác -> 404', async () => {
    const me = await loginAs();
    const other = await loginAs();
    const mine = (await api(me).add(ADDRESS)).body.address;
    expect((await api(other).update(mine._id, ADDRESS)).status).toBe(404);
    expect((await api(other).remove(mine._id)).status).toBe(404);
    expect((await api(other).setDefault(mine._id)).status).toBe(404);
    expect((await api(me).list()).body.addresses).toHaveLength(1);
    // id sai định dạng -> 404, không phải 500
    expect((await api(me).remove('abc')).status).toBe(404);
    expect((await api(me).update('abc', ADDRESS)).status).toBe(404);
  });
});

import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import User from '../src/models/auth/User.js';
import { normalizeText, searchTerms, userSearchKeywords } from '../src/utils/search.js';
import { backfillUserSearchKeywords } from '../src/services/admin/adminUser.service.js';
import { bearer, createAdmin } from './helpers.js';
import { loginAs } from './shop.helpers.js';

let admin;
beforeEach(async () => {
  admin = bearer((await createAdmin()).token);
});

const list = (qs = '') => request(app).get(`/api/admin/users?${qs}`).set(admin);
const names = async (qs) => (await list(qs)).body.items.map((u) => u.name);

describe('Từ khóa tìm kiếm', () => {
  it('bỏ dấu tiếng Việt, đ -> d', () => {
    expect(normalizeText('Đặng Thị Hòa')).toBe('dang thi hoa');
  });

  it('từ khóa: chữ trong tên, email, tên miền, SĐT (kể cả +84)', () => {
    expect(userSearchKeywords({ name: 'Nguyễn Thị Hòa', email: 'Hoa.Ng@Example.com', phone: '0912 345 678' })).toEqual([
      'nguyen',
      'thi',
      'hoa',
      'hoa.ng@example.com',
      'example.com',
      '0912345678',
    ]);
    expect(userSearchKeywords({ name: 'A', email: 'a@b.c', phone: '+84 912 345 678' })).toEqual(
      expect.arrayContaining(['84912345678', '0912345678'])
    );
  });

  it('chuỗi tìm -> regex tiền tố; SĐT gõ cách / chấm vẫn ra một số; ký tự đặc biệt được thoát', () => {
    expect(searchTerms('Thị  Hòa').map(String)).toEqual(['/^thi/', '/^hoa/']);
    expect(searchTerms('0912 345.678').map(String)).toEqual(['/^0912345678/']);
    expect(searchTerms('+84 912 345').map(String)).toEqual(['/^0912345/']);
    expect(searchTerms('hoa.nguyen@').map(String)).toEqual(['/^hoa\\.nguyen@/']);
    expect(searchTerms('(.*').map(String)).toEqual(['/^\\(\\.\\*/']);
    expect(searchTerms('   ')).toEqual([]);
    expect(searchTerms('a b c d e f g')).toHaveLength(5);
  });

  it('không lưu lộ ra API; đổi tên / SĐT thì từ khóa cập nhật theo', async () => {
    const me = await loginAs({ name: 'Trần Lan' });
    const res = await list();
    expect(res.body.items.find((u) => u.name === 'Trần Lan')).not.toHaveProperty('searchKeywords');

    await request(app).patch('/api/account/profile').set(me.auth).send({ name: 'Lê Thị Mai', phone: '0987654321' });
    expect(await names('q=mai')).toEqual(['Lê Thị Mai']);
    expect(await names('q=0987')).toEqual(['Lê Thị Mai']);
    expect(await names('q=lan')).toEqual([]);
  });
});

describe('Admin: tìm người dùng', () => {
  it('"hoa" khớp cả "Hòa" lẫn "Hoàng" (tiền tố, bỏ dấu); thêm từ để thu hẹp', async () => {
    await loginAs({ name: 'Nguyễn Thị Hòa' });
    await loginAs({ name: 'Hoàng Văn Đức' });
    expect((await names('q=hoa')).sort()).toEqual(['Hoàng Văn Đức', 'Nguyễn Thị Hòa']);
    expect(await names('q=hoa duc')).toEqual(['Hoàng Văn Đức']);
    expect(await names(`q=${encodeURIComponent('Đức')}`)).toEqual(['Hoàng Văn Đức']);
    expect(await names('q=example.com')).toEqual([]);
  });

  it('tìm theo đầu email, tên miền, SĐT; chuỗi toàn ký tự lạ không trả về ai', async () => {
    await loginAs({ name: 'Hoa', email: 'hoa.nguyen@example.com', phone: '0912345678' });
    await loginAs({ name: 'Lan', email: 'lan@shop.vn' });
    expect(await names('q=hoa.ng')).toEqual(['Hoa']);
    expect(await names('q=shop.vn')).toEqual(['Lan']);
    expect(await names(`q=${encodeURIComponent('0912-345')}`)).toEqual(['Hoa']);
    expect(await names('q=---')).toEqual([]);
  });

  it('MongoDB dùng index (IXSCAN), không quét cả collection', async () => {
    await User.syncIndexes();
    await loginAs({ name: 'Nguyễn Thị Hòa' });
    const plan = await User.find({ searchKeywords: { $all: searchTerms('thi hoa') } })
      .sort({ createdAt: -1, _id: -1 })
      .explain('queryPlanner');
    const text = JSON.stringify(plan[0]?.queryPlanner?.winningPlan ?? plan.queryPlanner.winningPlan);
    expect(text).toContain('IXSCAN');
    expect(text).not.toContain('COLLSCAN');
  });
});

describe('Admin: phân trang người dùng', () => {
  it('total / totalPages đúng theo bộ lọc, trang sau nối tiếp trang trước, không trùng', async () => {
    for (let i = 0; i < 12; i++) await loginAs({ name: `Khách ${String(i).padStart(2, '0')}` });
    const p1 = (await list('role=user&limit=5&page=1')).body;
    const p3 = (await list('role=user&limit=5&page=3')).body;
    expect(p1).toMatchObject({ page: 1, limit: 5, total: 12, totalPages: 3 });
    expect(p1.items.map((u) => u.name)).toEqual(['Khách 11', 'Khách 10', 'Khách 09', 'Khách 08', 'Khách 07']);
    expect(p3.items.map((u) => u.name)).toEqual(['Khách 01', 'Khách 00']);
    expect(p1.counts).toEqual({ all: 13, active: 13, locked: 0 });

    const p2 = (await list('role=user&limit=5&page=2')).body.items.map((u) => u._id);
    expect(new Set([...p1.items.map((u) => u._id), ...p2]).size).toBe(10);
  });

  it('limit tối đa 100; trang vượt quá thì danh sách rỗng', async () => {
    expect((await list('limit=999')).body.limit).toBe(100);
    const res = (await list('page=50')).body;
    expect(res.items).toEqual([]);
    expect(res.total).toBe(1);
  });
});

describe('Bổ sung từ khóa cho người dùng cũ', () => {
  it('chỉ đụng tới người chưa có, theo lô; chạy lại không làm gì', async () => {
    await loginAs({ name: 'Mới' });
    const ids = [];
    for (let i = 0; i < 5; i++) ids.push((await loginAs({ name: `Cũ Đặng ${i}`, email: `cu${i}@old.vn` })).user._id);
    await User.collection.updateMany({ _id: { $in: ids } }, { $unset: { searchKeywords: '' } });
    expect(await names('q=dang')).toEqual([]);

    expect(await backfillUserSearchKeywords({ batchSize: 2 })).toBe(5);
    expect(await names('q=dang')).toHaveLength(5);
    expect(await names('q=cu3@')).toEqual(['Cũ Đặng 3']);
    expect(await backfillUserSearchKeywords()).toBe(0);
  });
});

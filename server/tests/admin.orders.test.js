import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';

vi.mock('../src/services/catalog/storefront.service.js', async (importOriginal) => ({
  ...(await importOriginal()),
  notifyStorefront: vi.fn(async () => ({ ok: true })),
}));
vi.mock('../src/services/mail/mail.service.js', async (importOriginal) => ({
  ...(await importOriginal()),
  sendMail: vi.fn(async () => ({ ok: true })),
}));

const { default: app } = await import('../src/app.js');
const { default: Order } = await import('../src/models/order/Order.js');
const { notifyStorefront } = await import('../src/services/catalog/storefront.service.js');
const { sendMail } = await import('../src/services/mail/mail.service.js');
const { autoCancelStaleOrders } = await import('../src/services/order/order.service.js');
const { startOrderAutoCancelJob } = await import('../src/jobs/orderAutoCancel.job.js');
const { logger } = await import('../src/utils/logger.js');
const { ADDRESS, createProductWithStock, loginAs, stockOf } = await import('./shop.helpers.js');
const { bearer, createAdmin } = await import('./helpers.js');

let admin;
let customer;
let serum;
beforeEach(async () => {
  admin = bearer((await createAdmin()).token);
  customer = await loginAs({ name: 'Khách Hoa', email: `hoa${Date.now()}@test.com` });
  serum = await createProductWithStock({ name: 'Serum B5', variants: [{ name: '30ml', price: 150000, stock: 10 }] });
});

async function placeOrder(who = customer, qty = 2, address = ADDRESS) {
  await request(app)
    .post('/api/cart/items')
    .set(who.auth)
    .send({ productId: String(serum._id), variantId: String(serum.variants[0]._id), quantity: qty });
  const res = await request(app).post('/api/orders').set(who.auth).send({ address });
  expect(res.status).toBe(201);
  return res.body.order;
}
const setStatus = (orderNumber, body) =>
  request(app).patch(`/api/admin/orders/${orderNumber}/status`).set(admin).send(body);

describe('Admin: danh sách, chi tiết đơn', () => {
  it('chưa đăng nhập 401, khách thường 403', async () => {
    expect((await request(app).get('/api/admin/orders')).status).toBe(401);
    expect((await request(app).get('/api/admin/orders').set(customer.auth)).status).toBe(403);
    const order = await placeOrder();
    expect((await setStatus(order.orderNumber, { status: 'confirmed' }).set(customer.auth)).status).toBe(403);
  });

  it('danh sách mọi khách, mới nhất trước, kèm khách hàng, người nhận, số đơn theo trạng thái', async () => {
    const a = await placeOrder();
    const other = await loginAs({ name: 'Khách Lan' });
    const b = await placeOrder(other, 1, { ...ADDRESS, fullName: 'Trần Lan', phone: '0987654321' });
    await setStatus(a.orderNumber, { status: 'confirmed' });

    const res = await request(app).get('/api/admin/orders').set(admin);
    expect(res.body.items.map((o) => o.orderNumber)).toEqual([b.orderNumber, a.orderNumber]);
    expect(res.body.items[1]).toMatchObject({
      status: 'confirmed',
      customer: { name: 'Khách Hoa' },
      recipient: { fullName: ADDRESS.fullName, phone: ADDRESS.phone },
      itemCount: 2,
    });
    expect(res.body.counts).toEqual({ pending: 1, confirmed: 1, shipping: 0, delivered: 0, cancelled: 0 });
  });

  it('lọc theo trạng thái; tìm theo mã đơn, tên / SĐT người nhận, email khách', async () => {
    const a = await placeOrder();
    const other = await loginAs({ name: 'Khách Lan', email: 'lan.tran@example.com' });
    const b = await placeOrder(other, 1, { ...ADDRESS, fullName: 'Trần Lan', phone: '0987654321' });
    await setStatus(a.orderNumber, { status: 'confirmed' });
    const find = async (qs) => (await request(app).get(`/api/admin/orders?${qs}`).set(admin)).body.items.map((o) => o.orderNumber);

    expect(await find('status=pending')).toEqual([b.orderNumber]);
    expect(await find(`q=${a.orderNumber.slice(0, 10).toLowerCase()}`)).toContain(a.orderNumber);
    expect(await find('q=trần lan')).toEqual([b.orderNumber]);
    expect(await find('q=0987654')).toEqual([b.orderNumber]);
    expect(await find('q=lan.tran@')).toEqual([b.orderNumber]);
    expect(await find(`q=${encodeURIComponent('(.*')}`)).toEqual([]); // ký tự đặc biệt không làm lỗi regex
    expect(await find('status=evil&page=-1')).toHaveLength(2);
  });

  it('chi tiết kèm thông tin khách; mã không tồn tại 404', async () => {
    const order = await placeOrder();
    const res = await request(app).get(`/api/admin/orders/${order.orderNumber}`).set(admin);
    expect(res.body.order.user).toMatchObject({ name: 'Khách Hoa', email: customer.user.email });
    expect((await request(app).get('/api/admin/orders/DH000000AAAAAA').set(admin)).status).toBe(404);
  });
});

describe('Admin: đổi trạng thái', () => {
  it('Chờ xác nhận -> Đã xác nhận -> Đang giao -> Đã giao, ghi lịch sử (by admin, ghi chú)', async () => {
    const order = await placeOrder();
    for (const status of ['confirmed', 'shipping', 'delivered']) {
      const res = await setStatus(order.orderNumber, { status, note: `ghi chú ${status}` });
      expect(res.status, status).toBe(200);
      expect(res.body.order.status).toBe(status);
    }
    const saved = await Order.findById(order._id);
    expect(saved.statusHistory.map((h) => [h.status, h.by])).toEqual([
      ['pending', 'customer'],
      ['confirmed', 'admin'],
      ['shipping', 'admin'],
      ['delivered', 'admin'],
    ]);
    expect(saved.statusHistory[2].note).toBe('ghi chú shipping');
    expect(await stockOf(serum)).toBe(8); // giao xong không hoàn kho
  });

  it('Chờ xác nhận -> Đang giao luôn (bỏ qua xác nhận); Đã giao ghi deliveredAt', async () => {
    const order = await placeOrder();
    expect((await setStatus(order.orderNumber, { status: 'shipping' })).body.order.status).toBe('shipping');
    expect((await Order.findById(order._id)).deliveredAt).toBeNull();
    const before = Date.now();
    await setStatus(order.orderNumber, { status: 'delivered' });
    const saved = await Order.findById(order._id);
    expect(saved.deliveredAt.getTime()).toBeGreaterThanOrEqual(before);
  });

  it('chuyển sai thứ tự -> 409 (bỏ bước, quay lại, sửa đơn đã giao / đã hủy)', async () => {
    const order = await placeOrder();
    expect((await setStatus(order.orderNumber, { status: 'delivered' })).status).toBe(409);
    await setStatus(order.orderNumber, { status: 'confirmed' });
    const back = await setStatus(order.orderNumber, { status: 'confirmed' });
    expect(back.status).toBe(409);
    expect(back.body.message).toMatch(/Không thể chuyển đơn từ "Đã xác nhận" sang "Đã xác nhận"/);
    await setStatus(order.orderNumber, { status: 'shipping' });
    await setStatus(order.orderNumber, { status: 'delivered' });
    expect((await setStatus(order.orderNumber, { status: 'cancelled' })).status).toBe(409);
  });

  it('hủy đơn đã xác nhận / đang giao: hoàn kho, báo trang khách, gửi email cho khách', async () => {
    const order = await placeOrder();
    await setStatus(order.orderNumber, { status: 'confirmed' });
    await setStatus(order.orderNumber, { status: 'shipping' });
    vi.mocked(notifyStorefront).mockClear();
    vi.mocked(sendMail).mockClear();

    const res = await setStatus(order.orderNumber, { status: 'cancelled', note: 'Khách không nhận hàng' });
    expect(res.status).toBe(200);
    expect(res.body.order).toMatchObject({ status: 'cancelled', cancelledBy: 'admin', cancelReason: 'Khách không nhận hàng' });
    expect(await stockOf(serum)).toBe(10);
    expect(notifyStorefront).toHaveBeenCalledWith(['products']);
    await vi.waitFor(() => expect(sendMail).toHaveBeenCalledTimes(1));
    expect(vi.mocked(sendMail).mock.calls[0][0]).toMatchObject({
      to: customer.user.email,
      subject: `Đơn hàng ${order.orderNumber} đã bị hủy`,
    });
    expect(vi.mocked(sendMail).mock.calls[0][0].html).toContain('Khách không nhận hàng');
  });

  it('khách hủy đúng lúc admin xác nhận: chỉ một bên thành công, kho hoàn đúng', async () => {
    const order = await placeOrder();
    const [byAdmin, byCustomer] = await Promise.all([
      setStatus(order.orderNumber, { status: 'confirmed' }),
      request(app).post(`/api/orders/${order.orderNumber}/cancel`).set(customer.auth),
    ]);
    expect([byAdmin.status, byCustomer.status].sort()).toEqual([200, 409]);
    const saved = await Order.findById(order._id);
    expect(await stockOf(serum)).toBe(saved.status === 'cancelled' ? 10 : 8);
  });

  it('dữ liệu sai -> 400 (trạng thái lạ, về "Chờ xác nhận", ghi chú quá dài)', async () => {
    const order = await placeOrder();
    for (const body of [{ status: 'lost' }, { status: 'pending' }, { status: { $ne: 1 } }, { status: 'confirmed', note: 'x'.repeat(301) }]) {
      expect((await setStatus(order.orderNumber, body)).status, JSON.stringify(body)).toBe(400);
    }
  });
});

describe('Tự hủy đơn quá hạn', () => {
  // createdAt là trường không sửa được qua Mongoose (immutable) -> sửa thẳng trên collection
  const ageOrder = (order, hours) =>
    Order.collection.updateOne({ _id: new Order.base.Types.ObjectId(String(order._id)) }, { $set: { createdAt: new Date(Date.now() - hours * 3600 * 1000) } });

  it('chỉ hủy đơn "Chờ xác nhận" quá hạn, hoàn kho, ghi lịch sử bởi hệ thống', async () => {
    const old = await placeOrder(customer, 2);
    const fresh = await placeOrder(customer, 1);
    const oldConfirmed = await placeOrder(customer, 3);
    await ageOrder(old, 80);
    await ageOrder(oldConfirmed, 80);
    await setStatus(oldConfirmed.orderNumber, { status: 'confirmed' });
    expect(await stockOf(serum)).toBe(4);

    const cancelled = await autoCancelStaleOrders({ afterHours: 72 });
    expect(cancelled.map((o) => o.orderNumber)).toEqual([old.orderNumber]);
    expect(await stockOf(serum)).toBe(6);
    const saved = await Order.findById(old._id);
    expect(saved).toMatchObject({ status: 'cancelled', cancelledBy: 'system' });
    expect(saved.statusHistory.at(-1)).toMatchObject({ by: 'system', note: 'Tự động hủy do quá 72 giờ chưa được xác nhận' });
    expect((await Order.findById(fresh._id)).status).toBe('pending');
    expect((await Order.findById(oldConfirmed._id)).status).toBe('confirmed');

    // Chạy lại: không hủy / hoàn kho lần nữa
    expect(await autoCancelStaleOrders({ afterHours: 72 })).toEqual([]);
    expect(await stockOf(serum)).toBe(6);
  });

  it('một đơn lỗi khi hủy: báo lỗi, các đơn còn lại vẫn được hủy', async () => {
    const first = await placeOrder();
    const second = await placeOrder();
    await ageOrder(first, 110);
    await ageOrder(second, 100);
    const error = vi.spyOn(logger, 'error').mockImplementation(() => {});
    const update = vi.spyOn(Order, 'findOneAndUpdate').mockImplementationOnce(() => {
      throw new Error('DB lỗi');
    });
    try {
      const cancelled = await autoCancelStaleOrders({ afterHours: 72 });
      expect(cancelled).toHaveLength(1);
      expect(error).toHaveBeenCalledWith(expect.objectContaining({ area: 'order-auto-cancel' }), 'Không tự hủy được đơn');
    } finally {
      update.mockRestore();
      error.mockRestore();
    }
  });

  it('job: hủy đơn quá hạn, báo trang khách, gửi email; tắt khi afterHours = 0', async () => {
    expect(startOrderAutoCancelJob({ afterHours: 0, logger: { info: vi.fn(), error: vi.fn() } })).toBeNull();

    const old = await placeOrder();
    await ageOrder(old, 100);
    vi.mocked(sendMail).mockClear();
    vi.mocked(notifyStorefront).mockClear();
    const logger = { info: vi.fn(), error: vi.fn() };
    const job = startOrderAutoCancelJob({ afterHours: 72, intervalMinutes: 60, logger, firstRunDelayMs: 60_000 });
    try {
      const cancelled = await job.runOnce();
      expect(cancelled).toHaveLength(1);
      expect(notifyStorefront).toHaveBeenCalledWith(['products']);
      expect(sendMail).toHaveBeenCalledWith(expect.objectContaining({ to: customer.user.email, subject: expect.stringMatching(/đã bị hủy/) }));
      expect(vi.mocked(sendMail).mock.calls[0][0].html).toContain('tự động hủy');
      expect(logger.info).toHaveBeenCalledWith(
        expect.objectContaining({ count: 1, orderNumbers: [cancelled[0].orderNumber] }),
        'Đã tự hủy đơn quá hạn'
      );
    } finally {
      job.stop();
    }
  });
});

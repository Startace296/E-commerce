import crypto from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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
const { env } = await import('../src/config/env.js');
const { default: Order } = await import('../src/models/order/Order.js');
const { default: Coupon } = await import('../src/models/order/Coupon.js');
const { sendMail } = await import('../src/services/mail/mail.service.js');
const { autoCancelStaleOrders } = await import('../src/services/order/order.service.js');
const { verifyResult } = await import('../src/services/payment/momo.service.js');
const { logger } = await import('../src/utils/logger.js');
const { setSentryForTest } = await import('../src/utils/monitoring.js');
const { bearer, createAdmin } = await import('./helpers.js');
const { ADDRESS, createProductWithStock, loginAs, stockOf } = await import('./shop.helpers.js');

// Khóa giả cho test (không phải khóa MoMo thật)
const KEYS = { partnerCode: 'MOMOTEST', accessKey: 'test-access', secretKey: 'test-secret' };
const hmac = (raw) => crypto.createHmac('sha256', KEYS.secretKey).update(raw).digest('hex');

// Server MoMo giả: ghi lại các request, trả kết quả theo từng API
let momoCalls;
let momoReply;
function fakeMomo() {
  momoCalls = [];
  momoReply = {
    create: (body) => ({ resultCode: 0, message: 'Thành công.', payUrl: `https://test-payment.momo.vn/pay/${body.orderId}` }),
    refund: (body) => ({ resultCode: 0, message: 'Thành công.', transId: 9990001, orderId: body.orderId }),
  };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url, init) => {
      const body = JSON.parse(init.body);
      const api = url.split('/').pop();
      momoCalls.push({ url, api, body });
      return { json: async () => momoReply[api](body) };
    })
  );
}

// Kết quả MoMo gửi về, ký đúng thứ tự trường theo tài liệu MoMo
function momoResult({ orderId, amount, resultCode = 0, transId = 4088878653, message = 'Thành công.' }) {
  const p = {
    partnerCode: KEYS.partnerCode,
    orderId,
    requestId: orderId,
    amount: String(amount),
    orderInfo: 'Thanh toán đơn hàng',
    orderType: 'momo_wallet',
    transId: String(transId),
    resultCode: String(resultCode),
    message,
    payType: 'napas',
    responseTime: '1764553200000',
    extraData: '',
  };
  const raw = `accessKey=${KEYS.accessKey}&amount=${p.amount}&extraData=${p.extraData}&message=${p.message}&orderId=${p.orderId}&orderInfo=${p.orderInfo}&orderType=${p.orderType}&partnerCode=${p.partnerCode}&payType=${p.payType}&requestId=${p.requestId}&responseTime=${p.responseTime}&resultCode=${p.resultCode}&transId=${p.transId}`;
  return { ...p, signature: hmac(raw) };
}

let me;
let admin;
let serum;
const saved = { ...env.momo };
beforeEach(async () => {
  Object.assign(env.momo, KEYS);
  fakeMomo();
  me = await loginAs({ name: 'Khách A', email: `a${Date.now()}@test.com` });
  admin = bearer((await createAdmin()).token);
  serum = await createProductWithStock({ name: 'Serum', variants: [{ name: '30ml', price: 200000, stock: 5 }] });
});
afterEach(() => {
  Object.assign(env.momo, saved);
  vi.unstubAllGlobals();
});

const addToCart = (who, quantity = 1) =>
  request(app)
    .post('/api/cart/items')
    .set(who.auth)
    .send({ productId: String(serum._id), variantId: String(serum.variants[0]._id), quantity });
const placeMomo = async (who = me, body = {}) => {
  await addToCart(who, 1);
  return request(app).post('/api/orders').set(who.auth).send({ address: ADDRESS, paymentMethod: 'momo', ...body });
};
const lastAttempt = async (orderNumber) => (await Order.findOne({ orderNumber })).payment.attempts.at(-1).orderId;
const sendReturn = (params) => request(app).post('/api/payments/momo/return').send(params);
const sendIpn = (params) => request(app).post('/api/payments/momo/ipn').send(params);

describe('Bật / tắt MoMo', () => {
  it('thiếu khóa: MoMo tắt, đặt hàng MoMo bị từ chối; đủ khóa thì bật', async () => {
    Object.assign(env.momo, { secretKey: '' });
    const off = await request(app).get('/api/payments/methods');
    expect(off.body.methods).toEqual([
      expect.objectContaining({ key: 'cod', enabled: true }),
      expect.objectContaining({ key: 'momo', enabled: false }),
    ]);
    const res = await placeMomo();
    expect(res.status).toBe(400);
    expect(res.body.errors.paymentMethod).toMatch(/tạm tắt/);

    Object.assign(env.momo, KEYS);
    expect((await request(app).get('/api/payments/methods')).body.methods[1].enabled).toBe(true);
  });
});

describe('Đặt hàng thanh toán MoMo', () => {
  it('tạo đơn chờ thanh toán (giữ hàng), gửi MoMo yêu cầu có chữ ký đúng, trả payUrl; chưa gửi email', async () => {
    const res = await placeMomo();
    expect(res.status).toBe(201);
    const { order, payUrl } = res.body;
    expect(order).toMatchObject({ status: 'pending', paymentMethod: 'momo', total: 230000, payment: { status: 'unpaid' } });
    expect(new Date(order.payment.expiresAt).getTime() - Date.now()).toBeGreaterThan(29 * 60 * 1000);
    expect(await stockOf(serum)).toBe(4);

    const [call] = momoCalls;
    expect(call.url).toBe('https://test-payment.momo.vn/v2/gateway/api/create');
    const b = call.body;
    expect(b).toMatchObject({
      partnerCode: 'MOMOTEST',
      amount: 230000,
      requestType: 'payWithMethod',
      redirectUrl: 'http://localhost:3000/checkout/momo-return',
      ipnUrl: 'http://localhost:3000/api/payments/momo/ipn',
      lang: 'vi',
    });
    expect(b.orderId).toMatch(new RegExp(`^${order.orderNumber}-[0-9A-F]{6}$`));
    expect(b).not.toHaveProperty('accessKey'); // accessKey chỉ dùng để ký, không gửi đi
    const raw = `accessKey=${KEYS.accessKey}&amount=${b.amount}&extraData=${b.extraData}&ipnUrl=${b.ipnUrl}&orderId=${b.orderId}&orderInfo=${b.orderInfo}&partnerCode=${b.partnerCode}&redirectUrl=${b.redirectUrl}&requestId=${b.requestId}&requestType=${b.requestType}`;
    expect(b.signature).toBe(hmac(raw));
    expect(payUrl).toBe(`https://test-payment.momo.vn/pay/${b.orderId}`);
    expect(sendMail).not.toHaveBeenCalled();
  });

  it('MoMo từ chối / mất kết nối: đơn vẫn tạo (giữ hàng), khách bấm thanh toán lại được với mã giao dịch mới', async () => {
    momoReply.create = () => ({ resultCode: 99, message: 'Hệ thống bận' });
    const res = await placeMomo();
    expect(res.status).toBe(201);
    expect(res.body.payUrl).toBeNull();
    expect(res.body.paymentError).toMatch(/Hệ thống bận/);

    momoReply.create = (body) => ({ resultCode: 0, payUrl: `https://pay/${body.orderId}` });
    const retry = await request(app).post(`/api/orders/${res.body.order.orderNumber}/pay`).set(me.auth);
    expect(retry.status).toBe(200);
    expect(retry.body.payUrl).toMatch(/^https:\/\/pay\//);
    expect(momoCalls[1].body.orderId).not.toBe(momoCalls[0].body.orderId);

    vi.mocked(fetch).mockRejectedValueOnce(new Error('ECONNRESET'));
    const down = await request(app).post(`/api/orders/${res.body.order.orderNumber}/pay`).set(me.auth);
    expect(down.status).toBe(502);
    const other = await loginAs({ name: 'B' });
    expect((await request(app).post(`/api/orders/${res.body.order.orderNumber}/pay`).set(other.auth)).status).toBe(404);
  });
});

describe('Kết quả MoMo gửi về', () => {
  it('chữ ký đúng + thành công: đơn "Đã thanh toán", ghi mã giao dịch, gửi email; IPN tới sau không xử lý lần 2', async () => {
    const { order } = (await placeMomo()).body;
    const params = momoResult({ orderId: await lastAttempt(order.orderNumber), amount: 230000 });
    expect(verifyResult(params)).toBe(true);

    const res = await sendReturn(params);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ orderNumber: order.orderNumber, paid: true, paymentStatus: 'paid', orderStatus: 'pending' });
    const saved1 = await Order.findOne({ orderNumber: order.orderNumber });
    expect(saved1.payment).toMatchObject({ status: 'paid', transId: '4088878653', payType: 'napas' });
    expect(saved1.statusHistory.at(-1).note).toMatch(/Đã thanh toán qua MoMo/);
    await vi.waitFor(() => expect(sendMail).toHaveBeenCalledTimes(1));

    expect((await sendIpn(params)).status).toBe(204);
    expect((await Order.findOne({ orderNumber: order.orderNumber })).statusHistory).toHaveLength(saved1.statusHistory.length);
    expect(sendMail).toHaveBeenCalledTimes(1);
  });

  it('chữ ký sai / bị sửa số tiền / sai partnerCode -> 400, đơn không đổi', async () => {
    const { order } = (await placeMomo()).body;
    const params = momoResult({ orderId: await lastAttempt(order.orderNumber), amount: 230000 });
    expect((await sendReturn({ ...params, signature: 'x'.repeat(64) })).status).toBe(400);
    expect((await sendReturn({ ...params, amount: '1000' })).status).toBe(400);
    expect((await sendIpn({ ...params, partnerCode: 'KHAC' })).status).toBe(400);
    expect((await sendReturn({})).status).toBe(400);
    expect((await Order.findOne({ orderNumber: order.orderNumber })).payment.status).toBe('unpaid');
  });

  it('khách hủy thanh toán trên trang MoMo: vẫn chưa thanh toán, ghi lý do, thanh toán lại được', async () => {
    const { order } = (await placeMomo()).body;
    const params = momoResult({ orderId: await lastAttempt(order.orderNumber), amount: 230000, resultCode: 1006, message: 'Người dùng từ chối giao dịch.' });
    const res = await sendReturn(params);
    expect(res.body).toMatchObject({ paid: false, paymentStatus: 'unpaid', message: 'Người dùng từ chối giao dịch.' });
    expect((await Order.findOne({ orderNumber: order.orderNumber })).payment.lastError).toBe('Người dùng từ chối giao dịch.');
    expect((await request(app).post(`/api/orders/${order.orderNumber}/pay`).set(me.auth)).status).toBe(200);
  });
});

describe('Admin và đơn MoMo', () => {
  it('chưa thanh toán: không xác nhận / giao được (409), hủy được; đã thanh toán thì xác nhận bình thường', async () => {
    const { order } = (await placeMomo()).body;
    const status = (s) => request(app).patch(`/api/admin/orders/${order.orderNumber}/status`).set(admin).send({ status: s });
    const blocked = await status('confirmed');
    expect(blocked.status).toBe(409);
    expect(blocked.body.message).toMatch(/chưa được thanh toán/);
    expect((await status('shipping')).status).toBe(409);

    await sendReturn(momoResult({ orderId: await lastAttempt(order.orderNumber), amount: 230000 }));
    const ok = await status('confirmed');
    expect(ok.status).toBe(200);
    expect(ok.body.order.status).toBe('confirmed');
  });

  it('COD giao thành công -> "Đã thanh toán"', async () => {
    await addToCart(me, 1);
    const { order } = (await request(app).post('/api/orders').set(me.auth).send({ address: ADDRESS })).body;
    expect(order.payment.status).toBe('unpaid');
    for (const s of ['shipping', 'delivered']) {
      await request(app).patch(`/api/admin/orders/${order.orderNumber}/status`).set(admin).send({ status: s });
    }
    expect((await Order.findOne({ orderNumber: order.orderNumber })).payment.status).toBe('paid');
  });
});

describe('Hủy đơn đã thanh toán -> hoàn tiền', () => {
  async function paidOrder() {
    const { order } = (await placeMomo()).body;
    await sendReturn(momoResult({ orderId: await lastAttempt(order.orderNumber), amount: 230000, transId: 777 }));
    return order;
  }

  it('khách hủy: gọi MoMo hoàn đủ tiền theo mã giao dịch, đơn "Đã hoàn tiền", hoàn kho', async () => {
    const order = await paidOrder();
    const res = await request(app).post(`/api/orders/${order.orderNumber}/cancel`).set(me.auth).send({ reason: 'Đổi ý' });
    expect(res.status).toBe(200);
    expect(res.body.order).toMatchObject({ status: 'cancelled', payment: { status: 'refunded', refundTransId: '9990001' } });
    const refund = momoCalls.find((c) => c.api === 'refund').body;
    expect(refund).toMatchObject({ amount: 230000, transId: 777, partnerCode: 'MOMOTEST' });
    expect(refund.orderId).toMatch(new RegExp(`^${order.orderNumber}-RF`));
    const raw = `accessKey=${KEYS.accessKey}&amount=${refund.amount}&description=${refund.description}&orderId=${refund.orderId}&partnerCode=${refund.partnerCode}&requestId=${refund.requestId}&transId=${refund.transId}`;
    expect(refund.signature).toBe(hmac(raw));
    expect(await stockOf(serum)).toBe(5);
  });

  it('MoMo hoàn tiền thất bại: đơn vẫn hủy, ghi "Hoàn tiền thất bại"; admin thử lại thành công', async () => {
    const order = await paidOrder();
    momoReply.refund = () => ({ resultCode: 1001, message: 'Giao dịch thất bại do lỗi hệ thống' });
    const res = await request(app).patch(`/api/admin/orders/${order.orderNumber}/status`).set(admin).send({ status: 'cancelled', note: 'Hết hàng' });
    expect(res.body.order).toMatchObject({ status: 'cancelled', payment: { status: 'refund_failed' } });
    expect(res.body.order.payment.lastError).toMatch(/lỗi hệ thống/);

    momoReply.refund = (b) => ({ resultCode: 0, transId: 555, orderId: b.orderId });
    const retry = await request(app).post(`/api/admin/orders/${order.orderNumber}/refund`).set(admin);
    expect(retry.status).toBe(200);
    expect(retry.body.order.payment).toMatchObject({ status: 'refunded', refundTransId: '555' });
    expect((await request(app).post(`/api/admin/orders/${order.orderNumber}/refund`).set(admin)).status).toBe(409);
  });
});

describe('Quá hạn thanh toán', () => {
  it('đơn MoMo chưa trả quá hạn: tự hủy, hoàn kho, trả lượt mã; đơn đã trả và đơn COD giữ nguyên', async () => {
    await Coupon.create({ code: 'GIAM10', type: 'percent', value: 10, perUserLimit: null });
    const late = (await placeMomo(me, { couponCode: 'GIAM10' })).body.order;
    const paid = (await placeMomo()).body.order;
    await sendReturn(momoResult({ orderId: await lastAttempt(paid.orderNumber), amount: paid.total }));
    await addToCart(me, 1);
    const cod = (await request(app).post('/api/orders').set(me.auth).send({ address: ADDRESS })).body.order;
    expect(await stockOf(serum)).toBe(2);

    const cancelled = await autoCancelStaleOrders({ afterHours: 72, now: new Date(Date.now() + 31 * 60 * 1000) });
    expect(cancelled.map((o) => o.orderNumber)).toEqual([late.orderNumber]);
    const lateNow = await Order.findOne({ orderNumber: late.orderNumber });
    expect(lateNow).toMatchObject({ status: 'cancelled', cancelledBy: 'system' });
    expect(lateNow.cancelReason).toMatch(/quá hạn thanh toán/);
    expect(await stockOf(serum)).toBe(3);
    expect((await Coupon.findOne({ code: 'GIAM10' })).usedCount).toBe(0);
    expect((await Order.findOne({ orderNumber: cod.orderNumber })).status).toBe('pending');

    // Quá hạn thì không cho thanh toán lại nữa
    expect((await request(app).post(`/api/orders/${late.orderNumber}/pay`).set(me.auth)).status).toBe(409);
  });

  it('tiền về sau khi đơn đã bị hủy: ghi nhận rồi hoàn tiền ngay', async () => {
    const { order } = (await placeMomo()).body;
    const orderId = await lastAttempt(order.orderNumber);
    await autoCancelStaleOrders({ afterHours: 72, now: new Date(Date.now() + 31 * 60 * 1000) });

    const res = await sendIpn(momoResult({ orderId, amount: 230000 }));
    expect(res.status).toBe(204);
    const saved = await Order.findOne({ orderNumber: order.orderNumber });
    expect(saved).toMatchObject({ status: 'cancelled', payment: { status: 'refunded' } });
    expect(momoCalls.some((c) => c.api === 'refund')).toBe(true);
  });
});

describe('Log và báo lỗi', () => {
  let info;
  let warn;
  let error;
  const sentry = { captureException: vi.fn() };
  beforeEach(() => {
    info = vi.spyOn(logger, 'info').mockImplementation(() => {});
    warn = vi.spyOn(logger, 'warn').mockImplementation(() => {});
    error = vi.spyOn(logger, 'error').mockImplementation(() => {});
    setSentryForTest(sentry);
  });
  afterEach(() => {
    setSentryForTest(null);
    vi.restoreAllMocks();
  });

  it('IPN: ghi lần thanh toán thành công và lần lặp lại, kèm mã đơn để đối soát', async () => {
    const { order } = (await placeMomo()).body;
    const params = momoResult({ orderId: await lastAttempt(order.orderNumber), amount: 230000 });
    await sendIpn(params);
    await sendIpn(params);
    const expected = expect.objectContaining({ source: 'ipn', orderNumber: order.orderNumber, transId: '4088878653', amount: '230000' });
    expect(info).toHaveBeenCalledWith(expected, 'MoMo: đơn đã thanh toán');
    expect(info).toHaveBeenCalledWith(expected, 'MoMo: kết quả lặp lại, bỏ qua');
    expect(sentry.captureException).not.toHaveBeenCalled();
  });

  it('sai chữ ký: log mọi lần nhưng chỉ gửi Sentry một lần, không ghi chữ ký', async () => {
    const params = { ...momoResult({ orderId: 'DH-LA', amount: 1 }), signature: 'x'.repeat(64) };
    await sendIpn(params);
    await sendIpn(params);
    const rejected = error.mock.calls.filter(([, msg]) => msg === 'Từ chối kết quả MoMo: sai chữ ký');
    expect(rejected).toHaveLength(2);
    expect(rejected[0][0]).toMatchObject({ source: 'ipn', orderId: 'DH-LA' });
    expect(JSON.stringify(rejected)).not.toContain('xxxxxxxx');
    expect(sentry.captureException).toHaveBeenCalledTimes(1);
  });

  it('khách hủy thanh toán: chỉ ghi warn, không báo Sentry', async () => {
    const { order } = (await placeMomo()).body;
    await sendReturn(momoResult({ orderId: await lastAttempt(order.orderNumber), amount: 230000, resultCode: 1006, message: 'Từ chối' }));
    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({ source: 'return', resultCode: '1006', reason: 'Từ chối' }),
      'MoMo: thanh toán không thành công'
    );
    expect(sentry.captureException).not.toHaveBeenCalled();
  });

  it('hoàn tiền thất bại -> báo Sentry kèm mã đơn', async () => {
    const { order } = (await placeMomo()).body;
    await sendIpn(momoResult({ orderId: await lastAttempt(order.orderNumber), amount: 230000 }));
    momoReply.refund = () => ({ resultCode: 1001, message: 'lỗi hệ thống' });
    await request(app).post(`/api/orders/${order.orderNumber}/cancel`).set(me.auth).send({});
    expect(sentry.captureException).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Hoàn tiền thất bại: lỗi hệ thống' }),
      expect.objectContaining({
        tags: expect.objectContaining({ area: 'momo-refund', requestId: expect.any(String) }),
        extra: expect.objectContaining({ orderNumber: order.orderNumber, amount: 230000 }),
      })
    );
  });

  it('không gọi được MoMo -> báo lỗi gốc, khách vẫn đặt được đơn', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('ECONNREFUSED'); }));
    expect((await placeMomo()).status).toBe(201);
    expect(sentry.captureException).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'ECONNREFUSED' }),
      expect.objectContaining({ tags: expect.objectContaining({ area: 'momo' }) })
    );
  });
});

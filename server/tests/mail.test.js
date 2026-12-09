import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';

// nodemailer giả: ghi lại email thay vì gửi qua mạng
const sent = vi.hoisted(() => ({ list: [], fail: false }));
vi.mock('nodemailer', () => ({
  default: {
    createTransport: vi.fn(() => ({
      sendMail: vi.fn(async (msg) => {
        if (sent.fail) throw new Error('SMTP từ chối');
        sent.list.push(msg);
        return { messageId: `<id-${sent.list.length}@test>` };
      }),
    })),
  },
}));
vi.mock('../src/services/catalog/storefront.service.js', async (importOriginal) => ({
  ...(await importOriginal()),
  notifyStorefront: vi.fn(async () => ({ ok: true })),
}));

const { env } = await import('../src/config/env.js');
const { default: app } = await import('../src/app.js');
const { sendMail, resetMailTransport } = await import('../src/services/mail/mail.service.js');
const { buildOrderPlacedEmail, escapeHtml } = await import('../src/services/mail/orderMail.service.js');
const { ADDRESS, createProductWithStock, loginAs } = await import('./shop.helpers.js');

const original = { ...env.mail };
beforeEach(() => {
  sent.list = [];
  sent.fail = false;
  resetMailTransport();
  Object.assign(env.mail, { host: 'smtp.test.local', port: 587, user: 'u', pass: 'p', from: 'Shop <shop@test.local>' });
});
afterEach(() => {
  Object.assign(env.mail, original);
  resetMailTransport();
});

describe('sendMail', () => {
  it('gửi qua SMTP với địa chỉ gửi cấu hình sẵn', async () => {
    const r = await sendMail({ to: 'a@test.com', subject: 'Xin chào', html: '<b>x</b>', text: 'x' });
    expect(r).toMatchObject({ ok: true, messageId: '<id-1@test>' });
    expect(sent.list[0]).toMatchObject({ from: 'Shop <shop@test.local>', to: 'a@test.com', subject: 'Xin chào' });
  });

  it('chưa cấu hình SMTP -> không gửi; SMTP lỗi -> trả lỗi, không ném', async () => {
    env.mail.host = '';
    expect(await sendMail({ to: 'a@test.com', subject: 's', text: 't' })).toEqual({ ok: false, skipped: true });
    expect(sent.list).toHaveLength(0);

    env.mail.host = 'smtp.test.local';
    sent.fail = true;
    expect(await sendMail({ to: 'a@test.com', subject: 's', text: 't' })).toEqual({ ok: false, error: 'SMTP từ chối' });
  });
});

describe('Email xác nhận đặt hàng', () => {
  it('đặt hàng thành công -> gửi email tới khách: mã đơn, sản phẩm, tổng tiền, địa chỉ, link xem đơn', async () => {
    const me = await loginAs({ name: 'Hoa', email: `hoa${Date.now()}@test.com` });
    const p = await createProductWithStock({ name: 'Serum B5', variants: [{ name: '30ml', price: 150000, stock: 5 }] });
    await request(app).post('/api/cart/items').set(me.auth).send({ productId: String(p._id), variantId: String(p.variants[0]._id), quantity: 2 });
    const res = await request(app).post('/api/orders').set(me.auth).send({ address: ADDRESS, note: 'Giao giờ hành chính' });
    expect(res.status).toBe(201);
    const { orderNumber } = res.body.order;

    await vi.waitFor(() => expect(sent.list).toHaveLength(1));
    const mail = sent.list[0];
    expect(mail.to).toBe(me.user.email);
    expect(mail.subject).toBe(`Xác nhận đặt hàng ${orderNumber}`);
    for (const text of ['Serum B5', '30ml × 2', '300.000', 'Phí giao hàng', ADDRESS.street, 'Giao giờ hành chính', 'Thanh toán khi nhận hàng']) {
      expect(mail.html, text).toContain(text);
    }
    expect(mail.html).toContain(`${env.publicSiteUrl}/orders/${orderNumber}`);
    expect(mail.text).toContain(orderNumber);
  });

  it('SMTP lỗi: đơn hàng vẫn đặt thành công', async () => {
    sent.fail = true;
    const me = await loginAs();
    const p = await createProductWithStock();
    await request(app).post('/api/cart/items').set(me.auth).send({ productId: String(p._id), variantId: String(p.variants[0]._id) });
    expect((await request(app).post('/api/orders').set(me.auth).send({ address: ADDRESS })).status).toBe(201);
  });

  it('dữ liệu khách nhập được escape (không chèn được HTML / script vào email)', () => {
    expect(escapeHtml(`<script>alert("x")</script> & 'y'`)).toBe('&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;y&#39;');
    const order = {
      orderNumber: 'DH261127ABCDEF',
      createdAt: new Date(),
      items: [{ name: 'SP', variantName: '30ml', quantity: 1, lineTotal: 100 }],
      subtotal: 100,
      shippingFee: 0,
      total: 100,
      paymentMethod: 'cod',
      note: '<img src=x onerror=alert(1)>',
      shippingAddress: { ...ADDRESS, fullName: '<b>Hacker</b>' },
    };
    const { html } = buildOrderPlacedEmail(order, { name: '<i>Tên</i>' });
    expect(html).not.toContain('<img src=x');
    expect(html).not.toContain('<b>Hacker</b>');
    expect(html).toContain('&lt;b&gt;Hacker&lt;/b&gt;');
    expect(html).toContain('&lt;i&gt;Tên&lt;/i&gt;');
  });
});

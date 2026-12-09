import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import request from 'supertest';

// Chạy các kịch bản đặt / hủy đơn trên REPLICA SET (giống Atlas) để đi nhánh có transaction.
// tests/setup.js đã kết nối MongoDB standalone; file này đổi sang replica set riêng.
vi.mock('../src/services/catalog/storefront.service.js', async (importOriginal) => ({
  ...(await importOriginal()),
  notifyStorefront: vi.fn(async () => ({ ok: true })),
}));

const { default: app } = await import('../src/app.js');
const { default: Product } = await import('../src/models/catalog/Product.js');
const { default: Order } = await import('../src/models/order/Order.js');
const { default: Cart } = await import('../src/models/order/Cart.js');
const { supportsTransactions } = await import('../src/utils/transaction.js');
const { ADDRESS, createProductWithStock, loginAs, stockOf } = await import('./shop.helpers.js');

let replSet;
beforeAll(async () => {
  await mongoose.disconnect();
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(replSet.getUri());
  await Promise.all(Object.values(mongoose.models).map((m) => m.createCollection().then(() => m.syncIndexes())));
});
afterAll(async () => {
  await mongoose.disconnect();
  await replSet?.stop();
});

let me;
let serum;
let toner;
beforeEach(async () => {
  me = await loginAs();
  serum = await createProductWithStock({ name: 'Serum B5', variants: [{ name: '30ml', price: 150000, stock: 5 }] });
  toner = await createProductWithStock({ name: 'Toner', variants: [{ name: '100ml', price: 100000, stock: 1 }] });
});

const addToCart = (who, product, quantity) =>
  request(app)
    .post('/api/cart/items')
    .set(who.auth)
    .send({ productId: String(product._id), variantId: String(product.variants[0]._id), quantity });
const placeOrder = (who) => request(app).post('/api/orders').set(who.auth).send({ address: ADDRESS });

describe('Đặt / hủy đơn với transaction (replica set)', () => {
  it('nhận ra MongoDB hỗ trợ transaction', async () => {
    expect(await supportsTransactions()).toBe(true);
  });

  it('đặt hàng thành công: trừ kho, lưu đơn, xóa giỏ', async () => {
    await addToCart(me, serum, 2);
    const res = await placeOrder(me);
    expect(res.status).toBe(201);
    expect(await stockOf(serum)).toBe(3);
    expect((await Cart.findOne({ user: me.user._id })).items).toHaveLength(0);
  });

  it('lỗi ở bước cuối (lưu đơn): transaction hủy toàn bộ -> kho, số đã bán, giỏ đều như cũ', async () => {
    await addToCart(me, serum, 2);
    await addToCart(me, toner, 1);
    const spy = vi.spyOn(Order, 'create').mockRejectedValueOnce(new Error('DB lỗi giữa chừng'));
    try {
      const res = await placeOrder(me);
      expect(res.status).toBe(500);
    } finally {
      spy.mockRestore();
    }
    const p = await Product.findById(serum._id);
    expect(p.variants[0].stock).toBe(5);
    expect(p.soldCount).toBe(0);
    expect(await stockOf(toner)).toBe(1);
    expect((await Cart.findOne({ user: me.user._id })).items).toHaveLength(2); // giỏ trả lại nhờ rollback
    expect(await Order.countDocuments()).toBe(0);
  });

  it('không đủ hàng -> 409, không trừ kho, giỏ giữ nguyên', async () => {
    await addToCart(me, serum, 4);
    await Product.updateOne({ _id: serum._id }, { $set: { 'variants.0.stock': 3 } });
    const res = await placeOrder(me);
    expect(res.status).toBe(409);
    expect(await stockOf(serum)).toBe(3);
    expect((await Cart.findOne({ user: me.user._id })).items[0].quantity).toBe(4);
  });

  it('hai khách tranh món cuối: chỉ một người mua được', async () => {
    const other = await loginAs();
    await addToCart(me, toner, 1);
    await addToCart(other, toner, 1);
    const [a, b] = await Promise.all([placeOrder(me), placeOrder(other)]);
    expect([a.status, b.status].sort()).toEqual([201, 409]);
    expect(await stockOf(toner)).toBe(0);
    expect(await Order.countDocuments()).toBe(1);
  });

  it('bấm đặt 2 lần cùng lúc: chỉ 1 đơn', async () => {
    await addToCart(me, serum, 1);
    const results = await Promise.all([placeOrder(me), placeOrder(me)]);
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect(await Order.countDocuments()).toBe(1);
    expect(await stockOf(serum)).toBe(4);
  });

  it('hủy đơn hoàn kho; hủy 2 lần cùng lúc chỉ hoàn 1 lần', async () => {
    await addToCart(me, serum, 2);
    const { order } = (await placeOrder(me)).body;
    const url = `/api/orders/${order.orderNumber}/cancel`;
    const [a, b] = await Promise.all([request(app).post(url).set(me.auth), request(app).post(url).set(me.auth)]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect(await stockOf(serum)).toBe(5);
  });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';

// Không gọi sang trang khách thật, nhưng kiểm tra có báo xóa cache khi kho thay đổi
vi.mock('../src/services/catalog/storefront.service.js', async (importOriginal) => ({
  ...(await importOriginal()),
  notifyStorefront: vi.fn(async () => ({ ok: true })),
}));

const { default: app } = await import('../src/app.js');
const { default: Product } = await import('../src/models/catalog/Product.js');
const { default: Order } = await import('../src/models/order/Order.js');
const { default: Cart } = await import('../src/models/order/Cart.js');
const { notifyStorefront } = await import('../src/services/catalog/storefront.service.js');
const { generateOrderNumber } = await import('../src/services/order/order.service.js');
const { SHIPPING_FEE, FREE_SHIPPING_MIN } = await import('../src/services/order/pricing.js');
const { ADDRESS, createProductWithStock, loginAs, stockOf } = await import('./shop.helpers.js');

let me;
let serum;
let toner;
beforeEach(async () => {
  me = await loginAs({ name: 'Khách A' });
  serum = await createProductWithStock({
    name: 'Serum B5',
    variants: [
      { name: '30ml', price: 150000, stock: 5 },
      { name: '50ml', price: 250000, stock: 2, compareAtPrice: 300000 },
    ],
  });
  toner = await createProductWithStock({ name: 'Toner', variants: [{ name: '100ml', price: 100000, stock: 1 }] });
});

const addToCart = (who, product, i, quantity) =>
  request(app)
    .post('/api/cart/items')
    .set(who.auth)
    .send({ productId: String(product._id), variantId: String(product.variants[i]._id), quantity });
const placeOrder = (who, body = {}) => request(app).post('/api/orders').set(who.auth).send({ address: ADDRESS, ...body });

describe('POST /api/orders: tạo đơn', () => {
  it('lấy giá từ DB, trừ kho, cộng số đã bán, lưu giá lúc mua, xóa giỏ', async () => {
    await addToCart(me, serum, 0, 2); // 2 x 150k
    await addToCart(me, serum, 1, 1); // 1 x 250k -> 550k, miễn phí giao hàng
    // Client gửi kèm giá giả: bị bỏ qua hoàn toàn
    const res = await placeOrder(me, { note: '  Giao giờ hành chính  ', paymentMethod: 'cod', items: [{ price: 1 }], total: 1 });

    expect(res.status).toBe(201);
    const { order } = res.body;
    expect(order.orderNumber).toMatch(/^DH\d{6}[A-Z0-9]{6}$/);
    expect(order).toMatchObject({
      status: 'pending',
      paymentMethod: 'cod',
      note: 'Giao giờ hành chính',
      subtotal: 550000,
      shippingFee: 0,
      total: 550000,
      shippingAddress: ADDRESS,
    });
    expect(order.items).toEqual([
      expect.objectContaining({ name: 'Serum B5', variantName: '30ml', price: 150000, quantity: 2, lineTotal: 300000 }),
      expect.objectContaining({ name: 'Serum B5', variantName: '50ml', price: 250000, quantity: 1, lineTotal: 250000 }),
    ]);

    const p = await Product.findById(serum._id);
    expect(p.variants.map((v) => v.stock)).toEqual([3, 1]);
    expect(p.totalStock).toBe(4);
    expect(p.soldCount).toBe(3);
    expect((await Cart.findOne({ user: me.user._id })).items).toHaveLength(0);
    expect(notifyStorefront).toHaveBeenCalledWith(['products']);

    // Admin đổi giá sau đó: đơn cũ vẫn giữ giá lúc mua
    await Product.updateOne({ _id: serum._id }, { $set: { 'variants.0.price': 999000, name: 'Tên mới' } });
    const again = await request(app).get(`/api/orders/${order.orderNumber}`).set(me.auth);
    expect(again.body.order.items[0]).toMatchObject({ name: 'Serum B5', price: 150000 });
  });

  it('dưới mức miễn phí thì tính phí giao hàng', async () => {
    await addToCart(me, toner, 0, 1);
    const res = await placeOrder(me);
    expect(res.body.order).toMatchObject({ subtotal: 100000, shippingFee: SHIPPING_FEE, total: 100000 + SHIPPING_FEE });
    expect(FREE_SHIPPING_MIN).toBeGreaterThan(100000);
  });

  it('giỏ trống -> 400', async () => {
    const res = await placeOrder(me);
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/trống/);
  });

  it('không đủ hàng (admin giảm kho sau khi khách thêm vào giỏ) -> 409, không trừ kho, giỏ giữ nguyên', async () => {
    await addToCart(me, serum, 0, 4);
    await addToCart(me, toner, 0, 1);
    await Product.updateOne({ _id: serum._id }, { $set: { 'variants.0.stock': 3 } });

    const res = await placeOrder(me);
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/Serum B5 \(30ml\) chỉ còn 3 sản phẩm/);
    expect(await stockOf(serum)).toBe(3);
    expect(await stockOf(toner)).toBe(1);
    expect(await Order.countDocuments()).toBe(0);
    expect((await Cart.findOne({ user: me.user._id })).items.map((i) => i.quantity).sort()).toEqual([1, 4]);
  });

  it('sản phẩm bị ẩn sau khi thêm vào giỏ -> 409 "ngừng bán"', async () => {
    await addToCart(me, toner, 0, 1);
    await Product.updateOne({ _id: toner._id }, { isActive: false });
    const res = await placeOrder(me);
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/ngừng bán/);
  });

  it('giá đổi giữa lúc xem giỏ và lúc đặt (expectedTotal khác) -> 409, không trừ kho', async () => {
    await addToCart(me, serum, 0, 1);
    const cart = (await request(app).get('/api/cart').set(me.auth)).body.cart;
    await Product.updateOne({ _id: serum._id }, { $set: { 'variants.0.price': 180000 } });

    const res = await placeOrder(me, { expectedTotal: cart.total });
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/tổng tiền mới là 210\.000/);
    expect(await stockOf(serum)).toBe(5);
    expect((await Cart.findOne({ user: me.user._id })).items).toHaveLength(1);

    // Đặt lại với tổng mới -> thành công
    const ok = await placeOrder(me, { expectedTotal: 180000 + SHIPPING_FEE });
    expect(ok.status).toBe(201);
  });

  it('hai khách cùng mua món cuối cùng: chỉ một người mua được, kho không âm', async () => {
    const other = await loginAs({ name: 'Khách B' });
    await addToCart(me, toner, 0, 1);
    await addToCart(other, toner, 0, 1);

    const [a, b] = await Promise.all([placeOrder(me), placeOrder(other)]);
    expect([a.status, b.status].sort()).toEqual([201, 409]);
    expect(await stockOf(toner)).toBe(0);
    expect(await Order.countDocuments()).toBe(1);
    // Người không mua được vẫn còn món trong giỏ
    const loser = a.status === 409 ? me : other;
    expect((await Cart.findOne({ user: loser.user._id })).items).toHaveLength(1);
  });

  it('bấm "Đặt hàng" 2 lần cùng lúc: chỉ tạo 1 đơn, chỉ trừ kho 1 lần', async () => {
    await addToCart(me, serum, 0, 2);
    const [a, b] = await Promise.all([placeOrder(me), placeOrder(me)]);
    expect([a.status, b.status].sort()).toEqual([201, 400]);
    expect(await Order.countDocuments()).toBe(1);
    expect(await stockOf(serum)).toBe(3);
  });

  it('một món trừ kho thất bại giữa chừng -> hoàn kho các món đã trừ', async () => {
    await addToCart(me, serum, 0, 2);
    await addToCart(me, toner, 0, 1);
    // Mô phỏng: ngay trước khi trừ kho toner, có người khác mua mất (kiểm tra lúc đầu vẫn đủ)
    const original = Product.updateOne.bind(Product);
    const spy = vi.spyOn(Product, 'updateOne').mockImplementation(async (filter, update, ...rest) => {
      if (String(filter._id) === String(toner._id) && update.$inc?.['variants.$.stock'] < 0) {
        await original({ _id: toner._id }, { $set: { 'variants.0.stock': 0 } });
      }
      return original(filter, update, ...rest);
    });
    try {
      const res = await placeOrder(me);
      expect(res.status).toBe(409);
      expect(res.body.message).toMatch(/Toner \(100ml\) vừa hết hàng/);
    } finally {
      spy.mockRestore();
    }
    const p = await Product.findById(serum._id);
    expect(p.variants[0].stock).toBe(5); // đã hoàn
    expect(p.soldCount).toBe(0);
    expect(await Order.countDocuments()).toBe(0);
    expect((await Cart.findOne({ user: me.user._id })).items).toHaveLength(2);
  });

  it('dùng địa chỉ trong sổ (addressId); địa chỉ của người khác -> 404', async () => {
    const saved = await request(app).post('/api/account/addresses').set(me.auth).send({ ...ADDRESS, fullName: 'Người nhận sổ' });
    const addressId = saved.body.address._id;
    await addToCart(me, toner, 0, 1);
    const res = await request(app).post('/api/orders').set(me.auth).send({ addressId });
    expect(res.status).toBe(201);
    expect(res.body.order.shippingAddress.fullName).toBe('Người nhận sổ');

    const other = await loginAs();
    await addToCart(other, serum, 0, 1);
    const stolen = await request(app).post('/api/orders').set(other.auth).send({ addressId });
    expect(stolen.status).toBe(404);
    expect(await stockOf(serum)).toBe(5);
  });

  it('saveAddress: lưu địa chỉ mới vào sổ (không lưu trùng)', async () => {
    await addToCart(me, serum, 0, 1);
    await placeOrder(me, { saveAddress: true });
    await addToCart(me, serum, 0, 1);
    await placeOrder(me, { saveAddress: true });
    const book = (await request(app).get('/api/account/addresses').set(me.auth)).body.addresses;
    expect(book).toHaveLength(1);
    expect(book[0]).toMatchObject({ ...ADDRESS, isDefault: true });
  });

  it('dữ liệu sai -> 400 theo field; chưa đăng nhập -> 401', async () => {
    await addToCart(me, serum, 0, 1);
    const res = await request(app).post('/api/orders').set(me.auth).send({
      address: { ...ADDRESS, phone: '123', street: '' },
      paymentMethod: 'momo',
      note: 'x'.repeat(501),
    });
    expect(res.status).toBe(400);
    expect(Object.keys(res.body.errors).sort()).toEqual(['address.phone', 'address.street', 'note', 'paymentMethod']);
    expect((await request(app).post('/api/orders').send({ address: ADDRESS })).status).toBe(401);
    expect(await stockOf(serum)).toBe(5);
  });

  it('mã đơn: DH + yymmdd + 6 ký tự không dễ nhầm', () => {
    const code = generateOrderNumber(new Date('2026-11-27T10:00:00Z'));
    expect(code).toMatch(/^DH261127[2-9A-HJKMNP-Z]{6}$/);
  });
});

describe('Xem và hủy đơn', () => {
  async function orderOf(who, product = serum, qty = 2) {
    await addToCart(who, product, 0, qty);
    return (await placeOrder(who)).body.order;
  }

  it('lịch sử: chỉ đơn của mình, mới nhất trước, có xem trước sản phẩm', async () => {
    const first = await orderOf(me, serum, 1);
    const second = await orderOf(me, toner, 1);
    const other = await loginAs();
    await orderOf(other, serum, 1);

    const res = await request(app).get('/api/orders').set(me.auth);
    expect(res.body.total).toBe(2);
    expect(res.body.items.map((o) => o.orderNumber)).toEqual([second.orderNumber, first.orderNumber]);
    expect(res.body.items[0]).toMatchObject({ itemCount: 1, preview: [expect.objectContaining({ name: 'Toner' })] });
  });

  it('xem chi tiết đơn của người khác -> 404 (không lộ là có tồn tại)', async () => {
    const order = await orderOf(me);
    const other = await loginAs();
    expect((await request(app).get(`/api/orders/${order.orderNumber}`).set(other.auth)).status).toBe(404);
    expect((await request(app).get(`/api/orders/${order.orderNumber.toLowerCase()}`).set(me.auth)).status).toBe(200);
  });

  it('hủy đơn "Chờ xác nhận": hoàn kho, trừ lại số đã bán, ghi lịch sử', async () => {
    const order = await orderOf(me, serum, 2);
    expect(await stockOf(serum)).toBe(3);
    vi.mocked(notifyStorefront).mockClear();

    const res = await request(app).post(`/api/orders/${order.orderNumber}/cancel`).set(me.auth).send({ reason: 'Đặt nhầm' });
    expect(res.status).toBe(200);
    expect(res.body.order).toMatchObject({ status: 'cancelled', cancelReason: 'Đặt nhầm' });
    expect(res.body.order.statusHistory.map((h) => h.status)).toEqual(['pending', 'cancelled']);
    const p = await Product.findById(serum._id);
    expect(p.variants[0].stock).toBe(5);
    expect(p.soldCount).toBe(0);
    expect(notifyStorefront).toHaveBeenCalledWith(['products']);
  });

  it('hủy 2 lần cùng lúc: chỉ hoàn kho 1 lần', async () => {
    const order = await orderOf(me, serum, 2);
    const url = `/api/orders/${order.orderNumber}/cancel`;
    const [a, b] = await Promise.all([request(app).post(url).set(me.auth), request(app).post(url).set(me.auth)]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect(await stockOf(serum)).toBe(5);
  });

  it('không hủy được đơn đã xác nhận / đơn của người khác', async () => {
    const order = await orderOf(me);
    await Order.updateOne({ _id: order._id }, { status: 'confirmed' });
    const res = await request(app).post(`/api/orders/${order.orderNumber}/cancel`).set(me.auth);
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/Đã xác nhận/);

    const other = await loginAs();
    expect((await request(app).post(`/api/orders/${order.orderNumber}/cancel`).set(other.auth)).status).toBe(404);
    expect(await stockOf(serum)).toBe(3);
  });

  it('sản phẩm bị xóa sau khi đặt: vẫn hủy được, đơn vẫn hiện đúng', async () => {
    const order = await orderOf(me);
    await Product.deleteOne({ _id: serum._id });
    const res = await request(app).post(`/api/orders/${order.orderNumber}/cancel`).set(me.auth);
    expect(res.status).toBe(200);
    expect(res.body.order.items[0].name).toBe('Serum B5');
  });
});

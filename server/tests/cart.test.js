import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import Product from '../src/models/catalog/Product.js';
import Cart, { MAX_LINE_QUANTITY } from '../src/models/order/Cart.js';
import { SHIPPING_FEE } from '../src/services/order/pricing.js';
import { createProductWithStock, loginAs } from './shop.helpers.js';

let me;
let serum;
beforeEach(async () => {
  me = await loginAs();
  serum = await createProductWithStock({
    name: 'Serum B5',
    variants: [
      { name: '30ml', price: 150000, stock: 5 },
      { name: '50ml', price: 250000, stock: 0 },
    ],
  });
});

const body = (product, i = 0, quantity) => ({
  productId: String(product._id),
  variantId: String(product.variants[i]._id),
  ...(quantity !== undefined && { quantity }),
});
const add = (b) => request(app).post('/api/cart/items').set(me.auth).send(b);
const getCart = async () => (await request(app).get('/api/cart').set(me.auth)).body.cart;

describe('Giỏ hàng: thêm', () => {
  it('chưa đăng nhập -> 401 cho mọi API giỏ hàng', async () => {
    expect((await request(app).get('/api/cart')).status).toBe(401);
    expect((await request(app).post('/api/cart/items').send(body(serum))).status).toBe(401);
  });

  it('giỏ trống ban đầu', async () => {
    expect(await getCart()).toMatchObject({ items: [], count: 0, subtotal: 0, shippingFee: 0, total: 0, canCheckout: false });
  });

  it('thêm (mặc định 1), thêm lại cùng biến thể thì cộng dồn; trả về giỏ có giá mới nhất, tổng, phí giao', async () => {
    await add(body(serum));
    const res = await add(body(serum, 0, 2));
    expect(res.status).toBe(201);
    const { cart } = res.body;
    expect(cart.items).toHaveLength(1);
    expect(cart.items[0]).toMatchObject({
      name: 'Serum B5',
      variantName: '30ml',
      price: 150000,
      quantity: 3,
      stock: 5,
      lineTotal: 450000,
      status: 'ok',
    });
    expect(cart).toMatchObject({ count: 3, subtotal: 450000, shippingFee: SHIPPING_FEE, total: 450000 + SHIPPING_FEE, canCheckout: true });
  });

  it('vượt tồn kho (tính cả số đã có trong giỏ) -> 409, giỏ không đổi', async () => {
    await add(body(serum, 0, 4));
    const res = await add(body(serum, 0, 2));
    expect(res.status).toBe(409);
    expect(res.body.message).toBe('Chỉ còn 5 sản phẩm (giỏ hàng đã có 4)');
    expect(res.body.errors.quantity).toBe('Chỉ còn 5 sản phẩm');
    expect((await getCart()).count).toBe(4);
  });

  it('biến thể hết hàng -> 409; sản phẩm ẩn / biến thể lạ -> 404', async () => {
    expect((await add(body(serum, 1))).status).toBe(409);
    const hidden = await createProductWithStock({ isActive: false });
    expect((await add(body(hidden))).status).toBe(404);
    expect((await add({ productId: String(serum._id), variantId: String(hidden.variants[0]._id) })).status).toBe(404);
  });

  it('dữ liệu sai -> 400 (id sai, số lượng 0 / âm / lẻ / quá 99 / chuỗi)', async () => {
    for (const bad of [
      { productId: 'abc', variantId: 'x' },
      body(serum, 0, 0),
      body(serum, 0, -1),
      body(serum, 0, 1.5),
      body(serum, 0, MAX_LINE_QUANTITY + 1),
      body(serum, 0, '2'),
      { productId: { $ne: null }, variantId: { $ne: null } },
    ]) {
      expect((await add(bad)).status, JSON.stringify(bad)).toBe(400);
    }
  });

  it('hai request thêm cùng lúc: không mất số lượng nào', async () => {
    await Promise.all([add(body(serum, 0, 1)), add(body(serum, 0, 1)), add(body(serum, 0, 1))]);
    expect((await getCart()).count).toBe(3);
  });
});

describe('Giỏ hàng: sửa, xóa, kiểm tra tồn kho', () => {
  let itemId;
  beforeEach(async () => {
    itemId = (await add(body(serum, 0, 2))).body.cart.items[0]._id;
  });
  const patch = (quantity, id = itemId) => request(app).patch(`/api/cart/items/${id}`).set(me.auth).send({ quantity });

  it('sửa số lượng; tăng vượt tồn kho -> 409', async () => {
    expect((await patch(5)).body.cart.items[0].quantity).toBe(5);
    const res = await patch(6);
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/Chỉ còn 5/);
  });

  it('kho giảm sau khi thêm: giỏ báo "insufficient", không cho đặt; giảm số lượng thì hết cảnh báo', async () => {
    await Product.updateOne({ _id: serum._id }, { $set: { 'variants.0.stock': 1 } });
    let cart = await getCart();
    expect(cart.items[0]).toMatchObject({ status: 'insufficient', message: 'Chỉ còn 1 sản phẩm', lineTotal: 0 });
    expect(cart).toMatchObject({ canCheckout: false, subtotal: 0, count: 2 });

    // Giảm số lượng luôn được phép, kể cả khi đang vượt tồn kho
    cart = (await patch(1)).body.cart;
    expect(cart.items[0].status).toBe('ok');
    expect(cart.canCheckout).toBe(true);
  });

  it('hết hàng / ngừng bán / bị xóa: hiện trạng thái, vẫn xóa được khỏi giỏ', async () => {
    await Product.updateOne({ _id: serum._id }, { $set: { 'variants.0.stock': 0 } });
    expect((await getCart()).items[0]).toMatchObject({ status: 'out_of_stock', message: 'Hết hàng' });

    await Product.updateOne({ _id: serum._id }, { isActive: false });
    expect((await getCart()).items[0]).toMatchObject({ status: 'unavailable', message: 'Sản phẩm đã ngừng bán' });

    await Product.deleteOne({ _id: serum._id });
    expect((await getCart()).items[0]).toMatchObject({ status: 'unavailable', name: 'Sản phẩm không còn tồn tại' });

    const res = await request(app).delete(`/api/cart/items/${itemId}`).set(me.auth);
    expect(res.body.cart).toMatchObject({ items: [], count: 0 });
  });

  it('giá trong giỏ luôn là giá hiện tại (admin đổi giá)', async () => {
    await Product.updateOne({ _id: serum._id }, { $set: { 'variants.0.price': 120000 } });
    expect((await getCart()).items[0]).toMatchObject({ price: 120000, lineTotal: 240000 });
  });

  it('dòng không tồn tại / của người khác -> 404; xóa cả giỏ', async () => {
    expect((await patch(1, '507f1f77bcf86cd799439011')).status).toBe(404);
    expect((await patch(1, 'abc')).status).toBe(404);
    const other = await loginAs();
    expect((await request(app).patch(`/api/cart/items/${itemId}`).set(other.auth).send({ quantity: 1 })).status).toBe(404);

    const cleared = await request(app).delete('/api/cart').set(me.auth);
    expect(cleared.body.cart.count).toBe(0);
    expect((await Cart.findOne({ user: me.user._id })).items).toHaveLength(0);
  });
});

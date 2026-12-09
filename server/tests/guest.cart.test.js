import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import Product from '../src/models/catalog/Product.js';
import { createProductWithStock, loginAs } from './shop.helpers.js';

let serum;
let toner;
beforeEach(async () => {
  serum = await createProductWithStock({
    name: 'Serum B5',
    variants: [
      { name: '30ml', price: 150000, stock: 5 },
      { name: '50ml', price: 250000, stock: 0 },
    ],
  });
  toner = await createProductWithStock({ name: 'Toner', variants: [{ name: '100ml', price: 100000, stock: 3 }] });
});

const item = (p, i = 0, quantity = 1) => ({ productId: String(p._id), variantId: String(p.variants[i]._id), quantity });

describe('POST /api/cart/preview (khách chưa đăng nhập)', () => {
  it('không cần đăng nhập; trả cùng định dạng giỏ hàng, giá / tồn kho mới nhất, gộp dòng trùng', async () => {
    const res = await request(app)
      .post('/api/cart/preview')
      .send({ items: [item(serum, 0, 2), item(toner, 0, 1), item(serum, 0, 1)] });
    expect(res.status).toBe(200);
    const { cart } = res.body;
    expect(cart.items.map((l) => [l.name, l.quantity, l.status])).toEqual([
      ['Toner', 1, 'ok'],
      ['Serum B5', 3, 'ok'],
    ]);
    expect(cart.items[1]._id).toBe(String(serum.variants[0]._id)); // id dòng = variantId
    expect(cart).toMatchObject({ count: 4, subtotal: 550000, shippingFee: 0, total: 550000, canCheckout: true });
  });

  it('trạng thái từng dòng (hết hàng, không đủ, ngừng bán); giỏ rỗng', async () => {
    await Product.updateOne({ _id: toner._id }, { isActive: false });
    const res = await request(app)
      .post('/api/cart/preview')
      .send({ items: [item(serum, 0, 9), item(serum, 1, 1), item(toner)] });
    expect(res.body.cart.items.map((l) => l.status)).toEqual(['unavailable', 'out_of_stock', 'insufficient']);
    expect(res.body.cart.canCheckout).toBe(false);
    expect((await request(app).post('/api/cart/preview').send({ items: [] })).body.cart).toMatchObject({ items: [], count: 0 });
  });

  it('dữ liệu sai -> 400', async () => {
    for (const body of [{}, { items: 'x' }, { items: [{ productId: 'abc', variantId: 'x', quantity: 1 }] }, { items: [item(serum, 0, 0)] }, { items: Array(51).fill(item(serum)) }]) {
      expect((await request(app).post('/api/cart/preview').send(body)).status, JSON.stringify(body).slice(0, 60)).toBe(400);
    }
  });
});

describe('POST /api/cart/merge (vừa đăng nhập)', () => {
  it('cần đăng nhập', async () => {
    expect((await request(app).post('/api/cart/merge').send({ items: [item(serum)] })).status).toBe(401);
  });

  it('cộng thêm vào giỏ tài khoản; vượt tồn kho thì giảm về tồn kho và báo lại', async () => {
    const me = await loginAs();
    await request(app).post('/api/cart/items').set(me.auth).send(item(serum, 0, 2));

    const res = await request(app)
      .post('/api/cart/merge')
      .set(me.auth)
      .send({ items: [item(serum, 0, 4), item(toner, 0, 1)] });
    expect(res.status).toBe(200);
    const lines = Object.fromEntries(res.body.cart.items.map((l) => [l.name, l.quantity]));
    expect(lines).toEqual({ 'Serum B5': 5, Toner: 1 }); // 2 + 4 = 6 > tồn kho 5
    expect(res.body.notes).toEqual(['Serum B5 (30ml) chỉ còn 5 sản phẩm, giỏ hàng có 5']);
  });

  it('bỏ món hết hàng / ngừng bán, báo lại từng món', async () => {
    const me = await loginAs();
    await Product.updateOne({ _id: toner._id }, { isActive: false });
    const res = await request(app)
      .post('/api/cart/merge')
      .set(me.auth)
      .send({ items: [item(serum, 1, 1), item(toner, 0, 1), item(serum, 0, 1)] });
    expect(res.body.cart.items.map((l) => l.name)).toEqual(['Serum B5']);
    expect(res.body.notes).toEqual(['Serum B5 (50ml) đã hết hàng', 'Toner đã ngừng bán nên không được thêm vào giỏ']);
  });

  it('giỏ tài khoản đã đủ số còn lại -> không thêm, báo lại', async () => {
    const me = await loginAs();
    await request(app).post('/api/cart/items').set(me.auth).send(item(toner, 0, 3));
    const res = await request(app).post('/api/cart/merge').set(me.auth).send({ items: [item(toner, 0, 2)] });
    expect(res.body.cart.items[0].quantity).toBe(3);
    expect(res.body.notes[0]).toMatch(/đã có đủ số lượng còn lại \(3\)/);
  });
});

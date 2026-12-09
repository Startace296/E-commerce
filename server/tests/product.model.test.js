import { describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import Product from '../src/models/catalog/Product.js';

const ID = () => new mongoose.Types.ObjectId();
const make = (overrides = {}) =>
  new Product({
    name: 'Kem Chống Nắng',
    slug: `kcn-${Math.random()}`,
    category: ID(),
    brand: ID(),
    variants: [
      { name: '50ml', sku: `A${Math.random()}`.replace('.', ''), price: 300000, stock: 4 },
      { name: '100ml', sku: `B${Math.random()}`.replace('.', ''), price: 500000, stock: 6 },
    ],
    ...overrides,
  });

describe('Product model', () => {
  it('tính minPrice, maxPrice, totalStock, searchName khi lưu', async () => {
    const p = await make().save();
    expect(p.minPrice).toBe(300000);
    expect(p.maxPrice).toBe(500000);
    expect(p.totalStock).toBe(10);
    const raw = await Product.findById(p._id).select('+searchName').lean();
    expect(raw.searchName).toBe('kem chong nang');
  });

  it('mỗi biến thể có _id riêng; toJSON không lộ __v, searchName', async () => {
    const p = await make().save();
    expect(p.variants[0]._id).toBeDefined();
    const json = p.toJSON();
    expect(json).not.toHaveProperty('__v');
    expect(json).not.toHaveProperty('searchName');
  });

  it('cần ít nhất 1 biến thể', async () => {
    await expect(make({ variants: [] }).save()).rejects.toThrow(/biến thể/);
  });

  it('chặn trùng tên biến thể và SKU trong cùng sản phẩm', async () => {
    const p = make({
      variants: [
        { name: '50ml', sku: 'X1', price: 1 },
        { name: '50ML', sku: 'X1', price: 2 },
      ],
    });
    const err = await p.save().catch((e) => e);
    expect(err.errors['variants.1.name']).toBeDefined();
    expect(err.errors['variants.1.sku']).toBeDefined();
  });

  it('chặn giá gốc <= giá bán', async () => {
    const err = await make({ variants: [{ name: 'a', sku: 'Q1', price: 100, compareAtPrice: 100 }] })
      .save()
      .catch((e) => e);
    expect(err.errors['variants.0.compareAtPrice']).toBeDefined();
  });

  it('unique index chặn SKU trùng giữa 2 sản phẩm', async () => {
    await make({ variants: [{ name: 'a', sku: 'DUP', price: 1 }] }).save();
    const err = await make({ variants: [{ name: 'b', sku: 'dup', price: 1 }] }).save().catch((e) => e);
    expect(err.code).toBe(11000);
  });
});

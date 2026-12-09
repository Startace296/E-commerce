import Product from '../src/models/catalog/Product.js';
import { bearer, createBrandDoc, createCategoryDoc, createUser } from './helpers.js';

// Dữ liệu dùng chung cho test giỏ hàng / đơn hàng

export const ADDRESS = {
  fullName: 'Nguyễn Văn A',
  phone: '0912345678',
  province: 'TP. Hồ Chí Minh',
  district: 'Quận 1',
  ward: 'Phường Bến Nghé',
  street: '12 Lê Lợi',
};

let n = 0;
export async function createProductWithStock({ name, variants, isActive = true, category, brand } = {}) {
  n += 1;
  const cat = category ?? (await createCategoryDoc(`Danh mục ${n}`));
  const br = brand ?? (await createBrandDoc(`Brand ${n}`));
  const productName = name ?? `Sản phẩm ${n}`;
  return Product.create({
    name: productName,
    slug: `san-pham-${n}-${Date.now()}`,
    category: cat._id,
    brand: br._id,
    isActive,
    images: [{ url: `https://placehold.co/800x800/png?text=${n}`, publicId: null }],
    variants: (variants ?? [{ name: '50ml', price: 200000, stock: 10 }]).map((v, i) => ({
      sku: `SKU-${n}-${i}`,
      ...v,
    })),
  });
}

export async function loginAs(overrides = {}) {
  const { user, token } = await createUser(overrides);
  return { user, auth: bearer(token) };
}

export const variantOf = (product, i = 0) => product.variants[i];
export const stockOf = async (product, i = 0) => (await Product.findById(product._id)).variants[i].stock;

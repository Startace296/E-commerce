import User from '../src/models/auth/User.js';
import Category from '../src/models/catalog/Category.js';
import Brand from '../src/models/catalog/Brand.js';
import { slugify } from '../src/utils/slugify.js';
import { signAccessToken } from '../src/utils/token.js';

export async function createUser(overrides = {}) {
  const user = await User.create({
    name: 'Nguyễn Văn A',
    email: `user${Date.now()}${Math.random().toString(36).slice(2, 6)}@test.com`,
    password: 'secret123',
    ...overrides,
  });
  return { user, token: signAccessToken(user._id) };
}

// Đọc 1 cookie trong header Set-Cookie của response
export function getCookie(res, name) {
  const raw = (res.headers['set-cookie'] || []).find((c) => c.startsWith(`${name}=`));
  if (!raw) return null;
  const [pair, ...attrs] = raw.split(';').map((s) => s.trim());
  const expires = attrs.find((a) => a.toLowerCase().startsWith('expires='));
  return {
    value: pair.slice(name.length + 1),
    attrs: attrs.map((a) => a.toLowerCase()),
    expires: expires ? new Date(expires.slice('expires='.length)) : null,
  };
}

// ---------- Catalog ----------

export const FOLDER = 'cosmetics-shop';

export async function createAdmin() {
  return createUser({ role: 'admin' });
}

export const bearer = (token) => ({ Authorization: `Bearer ${token}` });

export async function createCategoryDoc(name = `Danh mục ${Math.random().toString(36).slice(2, 7)}`) {
  return Category.create({ name, slug: slugify(name) });
}

export async function createBrandDoc(name = `Brand ${Math.random().toString(36).slice(2, 7)}`, extra = {}) {
  return Brand.create({ name, slug: slugify(name), ...extra });
}

export const cloudImage = (n) => ({
  url: `https://res.cloudinary.com/demo/image/upload/v1/${FOLDER}/img${n}.jpg`,
  publicId: `${FOLDER}/img${n}`,
});

// Body hợp lệ cho POST /api/admin/products
export function productBody({ category, brand, ...overrides } = {}) {
  return {
    name: 'Serum Vitamin C',
    description: 'Mô tả',
    category: String(category),
    brand: String(brand),
    images: [cloudImage(1)],
    variants: [{ name: '30ml', price: 250000, stock: 10 }],
    ...overrides,
  };
}

import mongoose from 'mongoose';
import Cart, { MAX_CART_LINES, MAX_LINE_QUANTITY } from '../../models/order/Cart.js';
import Product from '../../models/catalog/Product.js';
import AppError from '../../utils/AppError.js';
import { computeTotals } from './pricing.js';

// Giỏ hàng của user đang đăng nhập. Giá, tồn kho luôn đọc mới từ Product mỗi lần xem giỏ.

const PRODUCT_FIELDS = 'name slug images variants isActive brand';

// Trạng thái từng dòng: chỉ "ok" mới được đặt hàng
export const LINE_STATUS = {
  ok: 'ok',
  unavailable: 'unavailable', // sản phẩm ẩn / bị xóa / biến thể bị xóa
  outOfStock: 'out_of_stock',
  insufficient: 'insufficient', // còn hàng nhưng ít hơn số lượng trong giỏ
};

async function getOrCreateCart(userId) {
  return Cart.findOneAndUpdate(
    { user: userId },
    { $setOnInsert: { user: userId, items: [] } },
    { upsert: true, returnDocument: 'after' }
  );
}

// Sửa giỏ: đọc -> sửa -> lưu. Hai request sửa cùng lúc thì request lưu sau bị VersionError
// (optimisticConcurrency) -> đọc lại và làm lại, không ghi đè mất thay đổi của request kia.
async function mutateCart(userId, mutate) {
  for (let attempt = 1; ; attempt++) {
    const cart = await getOrCreateCart(userId);
    await mutate(cart);
    try {
      await cart.save();
      return cart;
    } catch (err) {
      if (!(err instanceof mongoose.Error.VersionError) || attempt >= 3) throw err;
    }
  }
}

function describeLine(item, product) {
  const variant = product?.isActive ? product.variants.find((v) => v._id.equals(item.variant)) : null;
  const base = {
    _id: item._id,
    productId: item.product,
    variantId: item.variant,
    quantity: item.quantity,
    name: product?.name ?? 'Sản phẩm không còn tồn tại',
    slug: product?.slug ?? null,
    image: product?.images?.[0]?.url ?? null,
    brand: product?.brand?.name ?? null,
  };
  if (!variant) {
    return { ...base, status: LINE_STATUS.unavailable, message: 'Sản phẩm đã ngừng bán', lineTotal: 0 };
  }
  const line = {
    ...base,
    variantName: variant.name,
    sku: variant.sku,
    price: variant.price,
    compareAtPrice: variant.compareAtPrice ?? null,
    stock: variant.stock,
    lineTotal: variant.price * item.quantity,
  };
  if (variant.stock <= 0) return { ...line, status: LINE_STATUS.outOfStock, message: 'Hết hàng', lineTotal: 0 };
  if (item.quantity > variant.stock) {
    return { ...line, status: LINE_STATUS.insufficient, message: `Chỉ còn ${variant.stock} sản phẩm`, lineTotal: 0 };
  }
  return { ...line, status: LINE_STATUS.ok, message: '' };
}

/** Giỏ hàng kèm thông tin hiển thị + tổng tiền (chỉ tính các dòng đặt được) */
export async function describeCart(cart) {
  const items = cart?.items ?? [];
  const products = await Product.find({ _id: { $in: items.map((i) => i.product) } }, PRODUCT_FIELDS)
    .populate('brand', 'name')
    .lean();
  const byId = new Map(products.map((p) => [String(p._id), p]));
  // Mới thêm đứng trước
  const lines = items
    .map((item) => describeLine(item, byId.get(String(item.product))))
    .reverse();

  const subtotal = lines.reduce((sum, l) => sum + l.lineTotal, 0);
  return {
    items: lines,
    count: items.reduce((sum, i) => sum + i.quantity, 0),
    ...computeTotals(subtotal),
    canCheckout: lines.length > 0 && lines.every((l) => l.status === LINE_STATUS.ok),
  };
}

export async function getCart(userId) {
  return describeCart(await Cart.findOne({ user: userId }));
}

// Kiểm tra số lượng mong muốn của một biến thể so với tồn kho. Trả về biến thể nếu hợp lệ.
function assertAvailable(product, variantId, wantedTotal, alreadyInCart = 0) {
  const variant = product?.isActive ? product.variants.id(variantId) : null;
  if (!variant) throw new AppError('Sản phẩm đã ngừng bán hoặc không tồn tại', 404);
  if (variant.stock <= 0) throw new AppError('Phân loại này đã hết hàng', 409, { quantity: 'Hết hàng' });
  if (wantedTotal > MAX_LINE_QUANTITY) {
    throw new AppError(`Tối đa ${MAX_LINE_QUANTITY} sản phẩm mỗi loại`, 409, { quantity: `Tối đa ${MAX_LINE_QUANTITY}` });
  }
  if (wantedTotal > variant.stock) {
    const inCart = alreadyInCart ? ` (giỏ hàng đã có ${alreadyInCart})` : '';
    throw new AppError(`Chỉ còn ${variant.stock} sản phẩm${inCart}`, 409, {
      quantity: `Chỉ còn ${variant.stock} sản phẩm`,
    });
  }
  return variant;
}

export async function addItem(userId, { productId, variantId, quantity }) {
  const product = await Product.findById(productId);
  const cart = await mutateCart(userId, (c) => {
    const line = c.items.find((i) => i.product.equals(productId) && i.variant.equals(variantId));
    const current = line?.quantity ?? 0;
    assertAvailable(product, variantId, current + quantity, current);
    if (line) line.quantity = current + quantity;
    else {
      if (c.items.length >= MAX_CART_LINES) throw new AppError(`Giỏ hàng tối đa ${MAX_CART_LINES} sản phẩm`, 409);
      c.items.push({ product: productId, variant: variantId, quantity });
    }
  });
  return describeCart(cart);
}

export async function updateItem(userId, itemId, quantity) {
  const cart = await mutateCart(userId, async (c) => {
    const line = mongoose.isValidObjectId(itemId) ? c.items.id(itemId) : null;
    if (!line) throw new AppError('Không tìm thấy sản phẩm trong giỏ', 404);
    // Giảm số lượng luôn được phép (kể cả khi đang vượt tồn kho); tăng thì phải còn đủ hàng
    if (quantity > line.quantity) assertAvailable(await Product.findById(line.product), line.variant, quantity);
    line.quantity = quantity;
  });
  return describeCart(cart);
}

export async function removeItem(userId, itemId) {
  const cart = await mutateCart(userId, (c) => {
    const line = mongoose.isValidObjectId(itemId) ? c.items.id(itemId) : null;
    if (!line) throw new AppError('Không tìm thấy sản phẩm trong giỏ', 404);
    line.deleteOne();
  });
  return describeCart(cart);
}

export async function clearCart(userId) {
  await Cart.updateOne({ user: userId }, { $set: { items: [] } });
  return describeCart(null);
}

// ---------- Giỏ hàng của khách chưa đăng nhập (lưu ở trình duyệt) ----------

/** Xem giỏ của khách chưa đăng nhập: cùng định dạng với getCart, giá / tồn kho đọc mới từ DB */
export async function previewItems(items) {
  // Dòng giỏ ở trình duyệt chưa có _id: dùng variantId làm id dòng
  return describeCart({
    items: items.map((i) => ({ _id: i.variantId, product: i.productId, variant: i.variantId, quantity: i.quantity })),
  });
}

/**
 * Đăng nhập xong: gộp giỏ ở trình duyệt vào giỏ của tài khoản.
 * Cộng thêm vào số đã có, không vượt tồn kho / MAX_LINE_QUANTITY; bỏ món ngừng bán, hết hàng.
 * @returns {{ cart, notes: string[] }} notes: các món không thêm được hoặc bị giảm số lượng
 */
export async function mergeItems(userId, items) {
  const products = await Product.find({ _id: { $in: items.map((i) => i.productId) } });
  const byId = new Map(products.map((p) => [String(p._id), p]));
  let notes = [];

  const cart = await mutateCart(userId, (c) => {
    notes = []; // mutateCart có thể chạy lại khi xung đột
    for (const g of items) {
      const product = byId.get(String(g.productId));
      const variant = product?.isActive ? product.variants.id(g.variantId) : null;
      if (!variant) {
        notes.push(`${product?.name ?? 'Một sản phẩm'} đã ngừng bán nên không được thêm vào giỏ`);
        continue;
      }
      const label = `${product.name} (${variant.name})`;
      const line = c.items.find((i) => i.product.equals(product._id) && i.variant.equals(variant._id));
      const current = line?.quantity ?? 0;
      const wanted = Math.min(current + g.quantity, variant.stock, MAX_LINE_QUANTITY);
      if (wanted <= current) {
        notes.push(variant.stock <= 0 ? `${label} đã hết hàng` : `${label}: giỏ hàng đã có đủ số lượng còn lại (${variant.stock})`);
        continue;
      }
      if (wanted < current + g.quantity) notes.push(`${label} chỉ còn ${variant.stock} sản phẩm, giỏ hàng có ${wanted}`);
      if (line) line.quantity = wanted;
      else if (c.items.length >= MAX_CART_LINES) notes.push(`Giỏ hàng đã đủ ${MAX_CART_LINES} sản phẩm, không thêm được ${label}`);
      else c.items.push({ product: product._id, variant: variant._id, quantity: wanted });
    }
  });
  return { cart: await describeCart(cart), notes };
}

import { mergeCart } from "@/services/shop.service";
import { useCartStore } from "@/store/cartStore";

// Giỏ hàng của khách CHƯA đăng nhập, lưu ở localStorage (key "guestCart"): chỉ lưu id sản phẩm,
// id biến thể, số lượng. Giá / tồn kho luôn hỏi server (POST /api/cart/preview).
// Đăng nhập xong thì gộp vào giỏ của tài khoản (POST /api/cart/merge) rồi xóa giỏ ở trình duyệt.
//
// Không chứa thông tin nhạy cảm (khác với token: token chỉ nằm trong cookie httpOnly).

const KEY = "guestCart";
export const MAX_LINE_QUANTITY = 99;
export const MAX_LINES = 50;

const isLine = (i) =>
  i && typeof i.productId === "string" && typeof i.variantId === "string" && Number.isInteger(i.quantity) && i.quantity > 0;

function read() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(raw) ? raw.filter(isLine).slice(0, MAX_LINES) : [];
  } catch {
    return []; // dữ liệu hỏng / trình duyệt chặn storage
  }
}

function write(items) {
  try {
    if (items.length) localStorage.setItem(KEY, JSON.stringify(items));
    else localStorage.removeItem(KEY);
  } catch {
    // chế độ riêng tư chặn storage: bỏ qua
  }
}

export const guestCart = {
  items: read,
  count: () => read().reduce((sum, i) => sum + i.quantity, 0),
  quantityOf: (variantId) => read().find((i) => i.variantId === variantId)?.quantity ?? 0,

  /** Thêm (cộng dồn). Trả về lỗi nếu vượt giới hạn, không lưu gì khi lỗi. */
  add({ productId, variantId, quantity }, { stock = MAX_LINE_QUANTITY } = {}) {
    const items = read();
    const line = items.find((i) => i.variantId === variantId);
    const current = line?.quantity ?? 0;
    const max = Math.min(stock, MAX_LINE_QUANTITY);
    if (current + quantity > max) {
      const inCart = current ? ` (giỏ hàng đã có ${current})` : "";
      return { error: stock < MAX_LINE_QUANTITY ? `Chỉ còn ${stock} sản phẩm${inCart}` : `Tối đa ${MAX_LINE_QUANTITY} sản phẩm mỗi loại` };
    }
    if (line) line.quantity = current + quantity;
    else if (items.length >= MAX_LINES) return { error: `Giỏ hàng tối đa ${MAX_LINES} sản phẩm` };
    else items.push({ productId, variantId, quantity });
    write(items);
    return { items };
  },

  setQuantity(variantId, quantity) {
    write(read().map((i) => (i.variantId === variantId ? { ...i, quantity: Math.min(Math.max(1, quantity), MAX_LINE_QUANTITY) } : i)));
  },
  remove(variantId) {
    write(read().filter((i) => i.variantId !== variantId));
  },
  clear() {
    write([]);
  },
  restore(items) {
    write(items);
  },
};

// ---------- Gộp vào giỏ tài khoản khi đăng nhập ----------

let pendingMerge = null;

/**
 * Gộp giỏ ở trình duyệt vào giỏ tài khoản, CHỈ MỘT LẦN dù được gọi nhiều lần cùng lúc
 * (React StrictMode chạy effect 2 lần ở môi trường dev -> nếu không chặn sẽ gộp 2 lần, nhân đôi
 * số lượng). Xóa giỏ trình duyệt TRƯỚC khi gọi API; lỗi thì trả lại.
 * @returns Promise<cart> hoặc null nếu giỏ trình duyệt trống
 */
export function mergeGuestCartOnce() {
  if (pendingMerge) return pendingMerge;
  const items = read();
  if (!items.length) return null;
  guestCart.clear();
  pendingMerge = mergeCart(items)
    .then(({ cart, notes }) => {
      useCartStore.getState().setMergeNotes(notes);
      return cart;
    })
    .catch((err) => {
      guestCart.restore(items);
      throw err;
    })
    .finally(() => {
      pendingMerge = null;
    });
  return pendingMerge;
}

/** Trang giỏ / thanh toán chờ việc gộp (nếu đang chạy) xong rồi mới tải giỏ */
export function waitForGuestMerge() {
  return pendingMerge ? pendingMerge.catch(() => null) : Promise.resolve(null);
}

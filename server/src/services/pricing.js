// Phí giao hàng: một nơi duy nhất, giỏ hàng và đơn hàng dùng chung (client hiển thị theo số server trả).
export const SHIPPING_FEE = 30000;
export const FREE_SHIPPING_MIN = 500000;

// Miễn phí giao hàng xét theo tạm tính TRƯỚC giảm giá (dùng mã không làm mất miễn phí giao hàng).
export function computeTotals(subtotal, discount = 0) {
  const shippingFee = subtotal === 0 || subtotal >= FREE_SHIPPING_MIN ? 0 : SHIPPING_FEE;
  const off = Math.max(0, Math.min(discount, subtotal));
  return { subtotal, discount: off, shippingFee, total: subtotal - off + shippingFee, freeShippingMin: FREE_SHIPPING_MIN };
}

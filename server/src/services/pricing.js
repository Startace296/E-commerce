// Phí giao hàng: một nơi duy nhất, giỏ hàng và đơn hàng dùng chung (client hiển thị theo số server trả).
export const SHIPPING_FEE = 30000;
export const FREE_SHIPPING_MIN = 500000;

export function computeTotals(subtotal) {
  const shippingFee = subtotal === 0 || subtotal >= FREE_SHIPPING_MIN ? 0 : SHIPPING_FEE;
  return { subtotal, shippingFee, total: subtotal + shippingFee, freeShippingMin: FREE_SHIPPING_MIN };
}

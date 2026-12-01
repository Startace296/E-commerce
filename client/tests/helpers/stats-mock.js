// Dữ liệu /api/admin/stats giả cho test dashboard
export const statsOf = (months = 12, overrides = {}) => {
  const revenueByMonth = Array.from({ length: months }, (_, i) => {
    const d = new Date(Date.UTC(2026, 11 - (months - 1) + i, 1));
    const month = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    return { month, revenue: (i + 1) * 1_000_000, orders: i + 1 };
  });
  const revenue = revenueByMonth.reduce((s, m) => s + m.revenue, 0);
  const deliveredOrders = revenueByMonth.reduce((s, m) => s + m.orders, 0);
  return {
    period: { months },
    totals: { revenue, deliveredOrders, orders: deliveredOrders + 5, avgOrderValue: Math.round(revenue / deliveredOrders), customers: 40, buyers: 25 },
    ordersByStatus: { pending: 2, confirmed: 1, shipping: 1, delivered: deliveredOrders, cancelled: 1 },
    revenueByMonth,
    topProducts: [
      { productId: "p1", name: "Nước tẩy trang Sensibio", slug: "sensibio", quantity: 40, revenue: 12_600_000 },
      { productId: "p2", name: "Toner bí đao", slug: "toner-bi-dao", quantity: 20, revenue: 3_500_000 },
    ],
    coupons: {
      orders: 12,
      eligibleOrders: 80,
      discount: 1_450_000,
      sales: 9_800_000,
      top: [
        { code: "GIAM10", uses: 8, discount: 1_000_000, sales: 6_400_000 },
        { code: "FREESHIP", uses: 4, discount: 450_000, sales: 3_400_000 },
      ],
    },
    ...overrides,
  };
};

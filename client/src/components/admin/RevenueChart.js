"use client";

import { useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatCompactVnd, formatMonthLong, formatMonthShort, formatPrice } from "@/lib/format";

// Màu: một chuỗi số liệu -> một màu (màu thương hiệu rose-600, đã kiểm tra tương phản >= 3:1 trên
// nền trắng). Lưới / trục: xám nhạt, nét mảnh liền, lùi về sau để số liệu nổi bật.
const ACCENT = "#e11d48";
const GRID = "#e4e4e7";
const AXIS_TEXT = "#71717a";
const HOVER = "#fff1f2";

function ChartTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  // Giá trị là phần nổi bật, nhãn đi sau
  return (
    <div className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm shadow-sm">
      <p className="font-semibold text-zinc-900">{formatPrice(d.revenue)}</p>
      <p className="text-xs text-zinc-500">
        {formatMonthLong(d.month)} · {d.orders} đơn đã giao
      </p>
    </div>
  );
}

/**
 * Doanh thu theo tháng: biểu đồ cột một chuỗi (không cần chú thích, tiêu đề đã nói rõ),
 * cột tối đa 24px bo 4px ở đầu, tooltip khi rê chuột / di bàn phím, có bản bảng để đọc số liệu.
 */
export default function RevenueChart({ data }) {
  const [showTable, setShowTable] = useState(false);
  const best = data.reduce((top, m) => (m.revenue > (top?.revenue ?? 0) ? m : top), null);
  const total = data.reduce((sum, m) => sum + m.revenue, 0);

  return (
    <section className="rounded-xl border border-zinc-200 bg-white p-5" aria-labelledby="revenue-chart-title">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="revenue-chart-title" className="font-semibold">
            Doanh thu theo tháng
          </h2>
          <p className="text-xs text-zinc-500">
            Đơn đã giao, tính theo tháng giao hàng
            {best && ` · Cao nhất: ${formatMonthLong(best.month)} (${formatCompactVnd(best.revenue)})`}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowTable((v) => !v)}
          aria-pressed={showTable}
          className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
        >
          {showTable ? "Xem biểu đồ" : "Xem dạng bảng"}
        </button>
      </div>

      {showTable ? (
        <div className="max-h-80 overflow-y-auto">
          <table className="w-full text-sm" data-testid="revenue-table">
            <caption className="sr-only">Doanh thu theo tháng</caption>
            <thead className="text-left text-xs text-zinc-500">
              <tr>
                <th className="py-1.5">Tháng</th>
                <th className="py-1.5 text-right">Đơn đã giao</th>
                <th className="py-1.5 text-right">Doanh thu</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {data.map((m) => (
                <tr key={m.month} className="border-t border-zinc-100">
                  <td className="py-1.5">{formatMonthLong(m.month)}</td>
                  <td className="py-1.5 text-right">{m.orders}</td>
                  <td className="py-1.5 text-right">{formatPrice(m.revenue)}</td>
                </tr>
              ))}
              <tr className="border-t border-zinc-300 font-semibold">
                <td className="py-1.5">Tổng</td>
                <td className="py-1.5 text-right">{data.reduce((s, m) => s + m.orders, 0)}</td>
                <td className="py-1.5 text-right">{formatPrice(total)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      ) : total === 0 ? (
        <p className="flex h-72 items-center justify-center text-sm text-zinc-500">Chưa có doanh thu trong khoảng thời gian này.</p>
      ) : (
        <div className="h-72" data-testid="revenue-chart">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} accessibilityLayer>
              <CartesianGrid vertical={false} stroke={GRID} strokeWidth={1} />
              <XAxis
                dataKey="month"
                tickFormatter={formatMonthShort}
                tickLine={false}
                axisLine={{ stroke: GRID }}
                tick={{ fill: AXIS_TEXT, fontSize: 12 }}
                interval={data.length > 12 ? 1 : 0}
              />
              <YAxis
                tickFormatter={formatCompactVnd}
                tickLine={false}
                axisLine={false}
                tick={{ fill: AXIS_TEXT, fontSize: 12 }}
                width={72}
              />
              <Tooltip content={<ChartTooltip />} cursor={{ fill: HOVER }} />
              <Bar dataKey="revenue" name="Doanh thu" fill={ACCENT} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}

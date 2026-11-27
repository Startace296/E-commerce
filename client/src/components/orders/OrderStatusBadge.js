import { ORDER_STATUS } from "@/lib/orders";

export default function OrderStatusBadge({ status }) {
  const s = ORDER_STATUS[status] ?? { label: status, tone: "bg-zinc-100 text-zinc-700" };
  return (
    <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${s.tone}`} data-testid="order-status">
      {s.label}
    </span>
  );
}

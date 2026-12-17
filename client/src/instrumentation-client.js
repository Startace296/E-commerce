import { sentryOptions } from "@/lib/monitoring";

// Chạy trong trình duyệt trước khi trang tương tác được. Viết thẳng process.env.NEXT_PUBLIC_... ở
// điều kiện để lúc build Next bỏ hẳn nhánh này khi không có DSN.
if (process.env.NEXT_PUBLIC_SENTRY_DSN) {
  import("@sentry/nextjs").then((Sentry) => Sentry.init(sentryOptions)).catch(() => {});
}

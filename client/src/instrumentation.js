import { sentryOptions } from "@/lib/monitoring";

// Lỗi phía server của Next.js (render trang, route handler, proxy)
export async function register() {
  if (!process.env.NEXT_PUBLIC_SENTRY_DSN) return;
  const Sentry = await import("@sentry/nextjs");
  Sentry.init({
    ...sentryOptions,
    // Bộ mặc định gắn thêm phần đo hiệu năng và đọc request: không cần, chỉ bắt lỗi
    defaultIntegrations: false,
    integrations: [Sentry.linkedErrorsIntegration(), Sentry.contextLinesIntegration(), Sentry.nodeContextIntegration()],
  });
}

export async function onRequestError(...args) {
  if (!process.env.NEXT_PUBLIC_SENTRY_DSN) return;
  const Sentry = await import("@sentry/nextjs");
  await Sentry.captureRequestError(...args);
}

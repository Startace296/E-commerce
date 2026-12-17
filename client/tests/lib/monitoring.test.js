import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { reportBoundaryError, scrubBreadcrumb, scrubEvent } from "@/lib/monitoring";
import ProductsError from "@/app/products/error";

const captureException = vi.hoisted(() => vi.fn());
vi.mock("@sentry/nextjs", () => ({ captureException }));

afterEach(() => vi.unstubAllEnvs());

describe("theo dõi lỗi", () => {
  it("bỏ token trên URL, cookie, header, body, thông tin khách", () => {
    const event = scrubEvent({
      request: { method: "GET", url: "https://shop.com/reset-password?token=bimat", headers: { Cookie: "bimat" }, data: "bimat", query_string: "token=bimat" },
      user: { email: "bimat@x.com" },
      contexts: { nextjs: { request_path: "/verify-email?token=bimat" } },
    });
    expect(JSON.stringify(event)).not.toContain("bimat");
    expect(event.request.url).toBe("https://shop.com/reset-password");
    expect(event.contexts.nextjs.request_path).toBe("/verify-email");
  });

  it("breadcrumb: bỏ tham số URL; bỏ hẳn console và thao tác gõ / bấm", () => {
    expect(scrubBreadcrumb({ category: "navigation", data: { from: "/a?token=1", to: "/b#x" } }).data).toEqual({ from: "/a", to: "/b" });
    expect(scrubBreadcrumb({ category: "fetch", data: { url: "/api/x?q=1", status_code: 200 } }).data).toEqual({ url: "/api/x", status_code: 200 });
    expect(scrubBreadcrumb({ category: "ui.input" })).toBeNull();
    expect(scrubBreadcrumb({ category: "console" })).toBeNull();
  });

  it("không có DSN -> không gửi; có DSN -> gửi lỗi trình duyệt, bỏ qua lỗi server (có digest)", async () => {
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", "");
    await reportBoundaryError(new Error("a"));
    expect(captureException).not.toHaveBeenCalled();

    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", "https://k@o1.ingest.sentry.io/1");
    await reportBoundaryError(Object.assign(new Error("server"), { digest: "123" }));
    expect(captureException).not.toHaveBeenCalled();
    const err = new Error("trình duyệt");
    await reportBoundaryError(err);
    expect(captureException).toHaveBeenCalledWith(err);
  });

  it("trang lỗi sản phẩm: báo lỗi và vẫn cho thử lại", async () => {
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", "https://k@o1.ingest.sentry.io/1");
    const retry = vi.fn();
    const error = new Error("hỏng");
    render(<ProductsError error={error} retry={retry} />);
    await vi.waitFor(() => expect(captureException).toHaveBeenCalledWith(error));
    await userEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    expect(retry).toHaveBeenCalled();
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isAllowedTag, isValidSecret, parseTags, MAX_TAGS } from "@/lib/revalidate";

vi.mock("next/cache", () => ({ revalidateTag: vi.fn() }));
const { revalidateTag } = await import("next/cache");
const { POST } = await import("@/app/internal/revalidate/route");

const SECRET = "test-revalidate-secret-0123456789";

describe("parseTags / isAllowedTag", () => {
  it("chỉ nhận tag đã gắn trong catalog.server.js", () => {
    expect(isAllowedTag("products")).toBe(true);
    expect(isAllowedTag("categories")).toBe(true);
    expect(isAllowedTag("brands")).toBe(true);
    expect(isAllowedTag("product:serum-niacinamide-10-zinc-1")).toBe(true);
    for (const bad of ["users", "product:", "product:ABC", "product:a/b", "", null, { $ne: 1 }]) {
      expect(isAllowedTag(bad)).toBe(false);
    }
  });

  it("body hợp lệ -> tags (bỏ trùng); sai -> error", () => {
    expect(parseTags({ tags: ["products", "products", "brands"] })).toEqual({ tags: ["products", "brands"] });
    expect(parseTags({}).error).toMatch(/Thiếu/);
    expect(parseTags({ tags: [] }).error).toMatch(/Thiếu/);
    expect(parseTags({ tags: "products" }).error).toMatch(/Thiếu/);
    expect(parseTags({ tags: ["products", "users"] }).error).toMatch(/users/);
    expect(parseTags({ tags: Array(MAX_TAGS + 1).fill("products") }).error).toMatch(/Tối đa/);
  });
});

describe("isValidSecret", () => {
  it("đúng khóa -> true; sai, thiếu, độ dài khác -> false", () => {
    expect(isValidSecret(SECRET, SECRET)).toBe(true);
    expect(isValidSecret(`${SECRET}x`, SECRET)).toBe(false);
    expect(isValidSecret(SECRET.replace("0", "1"), SECRET)).toBe(false);
    expect(isValidSecret(null, SECRET)).toBe(false);
  });

  it("khóa cấu hình rỗng hoặc quá ngắn (< 16 ký tự) -> luôn từ chối", () => {
    expect(isValidSecret("", "")).toBe(false);
    expect(isValidSecret("short", "short")).toBe(false);
  });
});

describe("POST /internal/revalidate", () => {
  const call = (body, { secret = SECRET, raw } = {}) =>
    POST(
      new Request("http://localhost/internal/revalidate", {
        method: "POST",
        headers: { "content-type": "application/json", ...(secret && { "x-revalidate-secret": secret }) },
        body: raw ?? JSON.stringify(body),
      })
    );

  beforeEach(() => vi.stubEnv("REVALIDATE_SECRET", SECRET));
  afterEach(() => vi.unstubAllEnvs());

  it("đúng khóa -> xóa cache từng tag, không cho phục vụ dữ liệu cũ ({ expire: 0 })", async () => {
    const res = await call({ tags: ["products", "brands"] });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ revalidated: ["products", "brands"] });
    expect(revalidateTag).toHaveBeenCalledTimes(2);
    expect(revalidateTag).toHaveBeenCalledWith("products", { expire: 0 });
    expect(revalidateTag).toHaveBeenCalledWith("brands", { expire: 0 });
  });

  it("sai khóa / thiếu khóa -> 401, không xóa gì", async () => {
    expect((await call({ tags: ["products"] }, { secret: "wrong-secret-wrong-secret-wrong!!" })).status).toBe(401);
    expect((await call({ tags: ["products"] }, { secret: null })).status).toBe(401);
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it("server chưa cấu hình REVALIDATE_SECRET -> 503", async () => {
    vi.stubEnv("REVALIDATE_SECRET", "");
    expect((await call({ tags: ["products"] })).status).toBe(503);
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it("body không phải JSON / tag lạ -> 400", async () => {
    expect((await call(null, { raw: "{không phải json" })).status).toBe(400);
    const res = await call({ tags: ["users"] });
    expect(res.status).toBe(400);
    expect((await res.json()).message).toMatch(/users/);
    expect(revalidateTag).not.toHaveBeenCalled();
  });
});

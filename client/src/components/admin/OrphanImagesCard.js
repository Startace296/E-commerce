"use client";

import { useState } from "react";
import { cleanupOrphanImages, previewOrphanImages } from "@/services/catalog.service";
import { parseApiError } from "@/lib/api";
import { formatBytes } from "@/lib/format";

export const MAX_THUMBS = 24;

// Ảnh nhỏ cho lưới xem trước: nhờ Cloudinary cắt sẵn 160px thay vì tải ảnh gốc 2000px
export function thumbUrl(url) {
  if (typeof url !== "string" || !url.includes("res.cloudinary.com/") || !url.includes("/upload/")) return url;
  return url.replace("/upload/", "/upload/c_fill,w_160,h_160,f_auto,q_auto/");
}

function resultMessage({ deleted, failed, skipped }) {
  const parts = [`Đã xóa ${deleted.length} ảnh.`];
  if (skipped.length) parts.push(`${skipped.length} ảnh được giữ lại vì vừa được dùng hoặc không còn trên Cloudinary.`);
  if (failed.length) parts.push(`${failed.length} ảnh xóa lỗi, hãy thử lại sau.`);
  return parts.join(" ");
}

// Nút "Dọn ảnh mồ côi" ở trang /admin: xem trước -> xác nhận -> xóa đúng những ảnh đã xem.
// Server cũng tự chạy việc này định kỳ (IMAGE_CLEANUP_INTERVAL_HOURS).
export default function OrphanImagesCard() {
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(null); // "scan" | "delete" | null
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function scan() {
    setBusy("scan");
    setError("");
    setMessage("");
    try {
      setPreview(await previewOrphanImages());
    } catch (err) {
      setPreview(null);
      setError(parseApiError(err).message);
    } finally {
      setBusy(null);
    }
  }

  async function remove() {
    const count = preview.orphans.length;
    const warning = preview.safetyTripped
      ? "CẢNH BÁO: số ảnh này chiếm quá nửa thư mục ảnh của shop.\n"
      : "";
    if (!window.confirm(`${warning}Xóa vĩnh viễn ${count} ảnh khỏi Cloudinary? Không thể hoàn tác.`)) return;

    setBusy("delete");
    setError("");
    try {
      const result = await cleanupOrphanImages(
        preview.orphans.map((img) => img.publicId),
        { force: preview.safetyTripped }
      );
      setPreview(null);
      setMessage(resultMessage(result));
    } catch (err) {
      setError(parseApiError(err).message);
    } finally {
      setBusy(null);
    }
  }

  const orphans = preview?.orphans ?? [];

  return (
    <section className="mt-8 rounded-xl border border-zinc-200 bg-white p-5" aria-labelledby="orphan-images-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="orphan-images-title" className="font-semibold">
            Dọn ảnh mồ côi
          </h2>
          <p className="mt-1 max-w-xl text-sm text-zinc-500">
            Ảnh trên Cloudinary không còn sản phẩm hay thương hiệu nào dùng, ví dụ ảnh đã upload nhưng form không được
            lưu. Server cũng tự dọn định kỳ.
          </p>
        </div>
        <button
          type="button"
          onClick={scan}
          disabled={busy !== null}
          className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium hover:bg-zinc-50 disabled:opacity-50"
        >
          {busy === "scan" ? "Đang kiểm tra…" : preview ? "Kiểm tra lại" : "Kiểm tra ảnh mồ côi"}
        </button>
      </div>

      {error && (
        <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="mt-4 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">
          {message}
        </p>
      )}

      {preview && (
        <div className="mt-4" data-testid="orphan-preview">
          {orphans.length === 0 ? (
            <p className="text-sm text-zinc-700">Không có ảnh mồ côi nào cần xóa ({preview.scanned} ảnh đã kiểm tra).</p>
          ) : (
            <>
              <p className="text-sm text-zinc-700">
                Tìm thấy <strong>{orphans.length}</strong> ảnh mồ côi ({formatBytes(preview.totalBytes)}) trong tổng số{" "}
                {preview.scanned} ảnh.
              </p>
              {preview.safetyTripped && (
                <p role="alert" className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
                  Số ảnh định xóa chiếm quá nửa thư mục. Kiểm tra server có đang kết nối đúng database không trước khi
                  xóa.
                </p>
              )}
              <ul className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-8">
                {orphans.slice(0, MAX_THUMBS).map((img) => (
                  <li key={img.publicId} className="aspect-square overflow-hidden rounded-md bg-zinc-100" title={img.publicId}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- ảnh nhỏ từ Cloudinary */}
                    <img src={thumbUrl(img.url)} alt={img.publicId} loading="lazy" className="h-full w-full object-cover" />
                  </li>
                ))}
              </ul>
              {orphans.length > MAX_THUMBS && (
                <p className="mt-2 text-xs text-zinc-500">và {orphans.length - MAX_THUMBS} ảnh khác</p>
              )}
              <div className="mt-4 flex gap-2">
                <button
                  type="button"
                  onClick={remove}
                  disabled={busy !== null}
                  className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                >
                  {busy === "delete"
                    ? "Đang xóa…"
                    : `${preview.safetyTripped ? "Vẫn xóa" : "Xóa"} ${orphans.length} ảnh`}
                </button>
                <button
                  type="button"
                  onClick={() => setPreview(null)}
                  disabled={busy !== null}
                  className="rounded-lg px-4 py-2 text-sm text-zinc-600 hover:bg-zinc-100 disabled:opacity-50"
                >
                  Hủy
                </button>
              </div>
            </>
          )}
          {preview.tooNew > 0 && (
            <p className="mt-3 text-xs text-zinc-500">
              {preview.tooNew} ảnh chưa dùng nhưng mới upload chưa quá {preview.minAgeHours} giờ (có thể đang nằm trong
              form chưa lưu) nên chưa xóa.
            </p>
          )}
        </div>
      )}
    </section>
  );
}

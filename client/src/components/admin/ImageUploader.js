"use client";

import { useEffect, useRef, useState } from "react";
import { deleteUploadedImage, uploadImage } from "@/services/catalog.service";
import { parseApiError } from "@/lib/api";
import { checkImageFile } from "@/lib/validators";

let nextKey = 0;

// Quản lý danh sách ảnh của 1 sản phẩm (hoặc logo thương hiệu khi max = 1).
// - Chọn nhiều file -> mỗi file upload song song lên /api/admin/uploads/images, hiện tiến độ.
// - Upload xong ảnh mới được thêm vào value; form cha chỉ lưu khi bấm "Lưu".
// - Ảnh đầu tiên là ảnh đại diện; đổi thứ tự bằng nút ← →.
// - Bỏ ảnh vừa upload trong phiên này -> xóa luôn trên Cloudinary (tránh ảnh mồ côi).
//   Ảnh đã lưu từ trước thì để server xóa khi lưu sản phẩm.
//
// onChange nhận hàm cập nhật (prev => next): nhiều upload xong cùng lúc không ghi đè nhau.
export default function ImageUploader({ value, onChange, max = 10, onBusyChange, label = "Ảnh sản phẩm" }) {
  const inputRef = useRef(null);
  const [pending, setPending] = useState([]); // [{ key, name, preview, progress, error }]
  const [error, setError] = useState("");
  const uploadedHere = useRef(new Set());

  const uploading = pending.some((p) => !p.error);
  useEffect(() => onBusyChange?.(uploading), [uploading, onBusyChange]);

  // Giải phóng URL xem trước khi component bị gỡ
  const pendingRef = useRef(pending);
  useEffect(() => {
    pendingRef.current = pending;
  }, [pending]);
  useEffect(() => () => pendingRef.current.forEach((p) => URL.revokeObjectURL(p.preview)), []);

  const updatePending = (key, patch) =>
    setPending((list) => list.map((p) => (p.key === key ? { ...p, ...patch } : p)));
  const dropPending = (key) =>
    setPending((list) => {
      const item = list.find((p) => p.key === key);
      if (item) URL.revokeObjectURL(item.preview);
      return list.filter((p) => p.key !== key);
    });

  const onFiles = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = ""; // cho phép chọn lại cùng file
    setError("");

    const room = max - value.length - pending.filter((p) => !p.error).length;
    const messages = [];
    if (files.length > room) messages.push(`Chỉ thêm được ${Math.max(room, 0)} ảnh nữa (tối đa ${max})`);

    const accepted = [];
    for (const file of files.slice(0, Math.max(room, 0))) {
      const err = checkImageFile(file);
      if (err) messages.push(err);
      else accepted.push(file);
    }
    if (messages.length) setError(messages.join(". "));

    const items = accepted.map((file) => ({
      key: ++nextKey,
      file,
      name: file.name,
      preview: URL.createObjectURL(file),
      progress: 0,
      error: "",
    }));
    setPending((list) => [...list, ...items.map(({ file, ...rest }) => rest)]);

    await Promise.all(
      items.map(async ({ key, file }) => {
        try {
          const image = await uploadImage(file, (progress) => updatePending(key, { progress }));
          uploadedHere.current.add(image.publicId);
          onChange((prev) => [...prev, image]);
          dropPending(key);
        } catch (err) {
          updatePending(key, { error: parseApiError(err, "Upload thất bại").message });
        }
      })
    );
  };

  const remove = (index) => {
    const image = value[index];
    onChange((prev) => prev.filter((_, i) => i !== index));
    if (image.publicId && uploadedHere.current.has(image.publicId)) {
      uploadedHere.current.delete(image.publicId);
      deleteUploadedImage(image.publicId).catch(() => {}); // dọn dẹp, lỗi cũng không sao
    }
  };

  const move = (index, delta) =>
    onChange((prev) => {
      const next = [...prev];
      const target = index + delta;
      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });

  const canAdd = value.length + pending.filter((p) => !p.error).length < max;

  return (
    <div>
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-zinc-700">{label}</span>
        <span className="text-xs text-zinc-500">
          {value.length}/{max} · JPG, PNG, WEBP, AVIF · tối đa 5MB
        </span>
      </div>

      {error && (
        <p role="alert" className="mt-2 text-xs text-red-600">
          {error}
        </p>
      )}

      <ul className="mt-2 grid grid-cols-3 gap-3 sm:grid-cols-5" aria-label="Danh sách ảnh">
        {value.map((img, i) => (
          <li key={img.publicId || img.url} className="group relative aspect-square overflow-hidden rounded-lg border border-zinc-200 bg-zinc-50">
            {/* eslint-disable-next-line @next/next/no-img-element -- ảnh từ Cloudinary/URL ngoài, kích thước nhỏ */}
            <img src={img.url} alt={`Ảnh ${i + 1}`} className="h-full w-full object-cover" />
            {i === 0 && max > 1 && (
              <span className="absolute left-1 top-1 rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                Ảnh chính
              </span>
            )}
            <div className="absolute inset-x-0 bottom-0 flex justify-between bg-black/50 p-1 text-white">
              {max > 1 ? (
                <span className="flex gap-1">
                  <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Đưa ảnh ${i + 1} lên trước`} className="rounded px-1.5 hover:bg-white/20 disabled:opacity-30">
                    ←
                  </button>
                  <button type="button" onClick={() => move(i, 1)} disabled={i === value.length - 1} aria-label={`Đưa ảnh ${i + 1} ra sau`} className="rounded px-1.5 hover:bg-white/20 disabled:opacity-30">
                    →
                  </button>
                </span>
              ) : (
                <span />
              )}
              <button type="button" onClick={() => remove(i)} aria-label={`Xóa ảnh ${i + 1}`} className="rounded px-1.5 hover:bg-red-500">
                ✕
              </button>
            </div>
          </li>
        ))}

        {pending.map((p) => (
          <li key={p.key} className="relative aspect-square overflow-hidden rounded-lg border border-dashed border-zinc-300 bg-zinc-50">
            {/* eslint-disable-next-line @next/next/no-img-element -- xem trước file cục bộ (blob:) */}
            <img src={p.preview} alt={`Đang tải ${p.name}`} className="h-full w-full object-cover opacity-50" />
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 p-2 text-center text-xs">
              {p.error ? (
                <>
                  <span className="font-medium text-red-700">{p.error}</span>
                  <button type="button" onClick={() => dropPending(p.key)} className="rounded bg-white px-2 py-0.5 text-zinc-700 shadow">
                    Bỏ qua
                  </button>
                </>
              ) : (
                <span role="status" className="rounded bg-white/90 px-2 py-0.5 font-medium text-zinc-800">
                  Đang tải {p.progress}%
                </span>
              )}
            </div>
          </li>
        ))}

        {canAdd && (
          <li>
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="flex aspect-square w-full flex-col items-center justify-center rounded-lg border-2 border-dashed border-zinc-300 text-sm text-zinc-500 transition hover:border-rose-400 hover:text-rose-600"
            >
              <span className="text-2xl leading-none">+</span>
              Thêm ảnh
            </button>
          </li>
        )}
      </ul>

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif"
        multiple={max > 1}
        onChange={onFiles}
        className="hidden"
        data-testid="image-input"
        aria-label={`Chọn ${label.toLowerCase()}`}
      />
    </div>
  );
}

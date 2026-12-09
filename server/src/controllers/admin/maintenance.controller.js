import { cleanupOrphanImages } from '../../services/media/imageCleanup.service.js';

const toPreview = (r) => ({
  scanned: r.scanned,
  tooNew: r.tooNew,
  minAgeHours: r.minAgeHours,
  totalBytes: r.totalBytes,
  safetyTripped: r.safetyTripped,
  orphans: r.orphans.map(({ publicId, url, bytes, createdAt }) => ({ publicId, url, bytes, createdAt })),
});

export async function previewOrphanImages(req, res) {
  const result = await cleanupOrphanImages({ dryRun: true });
  res.json(toPreview(result));
}

// Chỉ xóa ảnh trong publicIds mà lúc này VẪN là ảnh mồ côi đủ cũ (kiểm tra lại từ đầu).
export async function cleanupOrphanImagesHandler(req, res) {
  const { publicIds, force } = req.body;
  const r = await cleanupOrphanImages({ only: publicIds, force });
  res.json({ deleted: r.deleted, failed: r.failed, skipped: r.skipped });
}

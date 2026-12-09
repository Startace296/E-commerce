import { isOwnPublicId, uploadImage } from '../../services/media/cloudinary.service.js';
import { deleteImagesIfUnused } from '../../services/catalog/catalog.helpers.js';
import AppError from '../../utils/AppError.js';

// POST /api/admin/uploads/images (multipart, field "image") -> { image: { url, publicId } }
// Ảnh chỉ được gắn vào sản phẩm khi admin bấm Lưu form.
export async function uploadProductImage(req, res) {
  try {
    const image = await uploadImage(req.file.buffer);
    res.status(201).json({ image });
  } catch (err) {
    // Cloudinary từ chối (file không phải ảnh thật, sai key...) -> 4xx/502 thay vì 500
    const status = err?.http_code;
    if (status === 400) throw new AppError('File không phải ảnh hợp lệ', 400);
    throw new AppError('Không upload được ảnh lên Cloudinary', 502);
  }
}

// DELETE /api/admin/uploads/images { publicId }
// Dọn ảnh vừa upload nhưng admin bỏ khỏi form trước khi lưu. Ảnh đang được sản phẩm
// hoặc thương hiệu dùng thì KHÔNG bị xóa.
export async function deleteUploadedImage(req, res) {
  const { publicId } = req.body || {};
  if (!isOwnPublicId(publicId)) throw new AppError('publicId không hợp lệ', 400);
  await deleteImagesIfUnused([publicId]);
  res.status(204).end();
}

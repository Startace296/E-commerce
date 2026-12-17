import { v2 as cloudinary } from 'cloudinary';
import { env } from '../../config/env.js';
import { logger } from '../../utils/logger.js';

// Bọc SDK Cloudinary trong một module riêng: phần còn lại của app không phụ thuộc trực tiếp
// vào SDK, và test chỉ cần mock module này.

let configured = false;

export function isCloudinaryEnabled() {
  const { cloudName, apiKey, apiSecret } = env.cloudinary;
  return Boolean(cloudName && apiKey && apiSecret);
}

function client() {
  if (!configured) {
    cloudinary.config({
      cloud_name: env.cloudinary.cloudName,
      api_key: env.cloudinary.apiKey,
      api_secret: env.cloudinary.apiSecret,
      secure: true,
    });
    configured = true;
  }
  return cloudinary;
}

// Chỉ ảnh nằm trong thư mục của shop mới được nhận và xóa: client không thể khiến server
// xóa ảnh khác trên cùng tài khoản Cloudinary bằng cách gửi publicId bất kỳ.
export function isOwnPublicId(publicId) {
  return typeof publicId === 'string' && publicId.startsWith(`${env.cloudinary.folder}/`);
}

// Upload buffer (từ multer memoryStorage) -> { url, publicId }
// subfolder: thư mục con trong CLOUDINARY_FOLDER (vd. "reviews" cho ảnh khách gửi kèm đánh giá)
export function uploadImage(buffer, { subfolder = '', maxSize = 2000 } = {}) {
  return new Promise((resolve, reject) => {
    const stream = client().uploader.upload_stream(
      {
        folder: subfolder ? `${env.cloudinary.folder}/${subfolder}` : env.cloudinary.folder,
        resource_type: 'image',
        // Ảnh gốc từ điện thoại có thể rất lớn: giới hạn cạnh dài khi lưu
        transformation: [{ width: maxSize, height: maxSize, crop: 'limit' }],
      },
      (err, result) => {
        if (err) return reject(err);
        resolve({ url: result.secure_url, publicId: result.public_id });
      }
    );
    stream.end(buffer);
  });
}

// Liệt kê toàn bộ ảnh trong thư mục của shop -> [{ publicId, url, bytes, createdAt }].
// Admin API trả tối đa 500 ảnh mỗi lần, đi tiếp bằng next_cursor.
export async function listImages() {
  const images = [];
  let cursor;
  do {
    const page = await client().api.resources({
      type: 'upload',
      resource_type: 'image',
      prefix: `${env.cloudinary.folder}/`,
      max_results: 500,
      next_cursor: cursor,
    });
    for (const r of page.resources || []) {
      if (isOwnPublicId(r.public_id)) {
        images.push({
          publicId: r.public_id,
          url: r.secure_url,
          bytes: r.bytes ?? 0,
          createdAt: new Date(r.created_at),
        });
      }
    }
    cursor = page.next_cursor;
  } while (cursor);
  return images;
}

// Xóa nhiều ảnh, bỏ qua lỗi từng ảnh: ảnh mồ côi trên Cloudinary không đáng để làm hỏng
// thao tác của admin (sản phẩm đã lưu/xóa xong trong DB). Ảnh sót lại sẽ được job dọn ảnh
// mồ côi xóa sau. Trả về { deleted, failed } để job đếm được.
export async function deleteImages(publicIds = []) {
  const ids = [...new Set(publicIds)].filter(isOwnPublicId);
  const outcome = { deleted: [], failed: [] };
  if (!ids.length || !isCloudinaryEnabled()) return outcome;
  const results = await Promise.allSettled(
    ids.map((id) => client().uploader.destroy(id, { resource_type: 'image' }))
  );
  results.forEach((r, i) => {
    // destroy trả { result: 'not found' } nếu ảnh đã không còn: coi như đã xóa xong
    if (r.status === 'fulfilled' && ['ok', 'not found'].includes(r.value?.result)) {
      outcome.deleted.push(ids[i]);
      return;
    }
    outcome.failed.push(ids[i]);
    const reason = r.status === 'rejected' ? r.reason?.message : r.value?.result;
    logger.warn({ publicId: ids[i], reason }, 'Không xóa được ảnh Cloudinary');
  });
  return outcome;
}

import { v2 as cloudinary } from 'cloudinary';
import { env } from '../config/env.js';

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
export function uploadImage(buffer) {
  return new Promise((resolve, reject) => {
    const stream = client().uploader.upload_stream(
      {
        folder: env.cloudinary.folder,
        resource_type: 'image',
        // Ảnh gốc từ điện thoại có thể rất lớn: giới hạn cạnh dài 2000px khi lưu
        transformation: [{ width: 2000, height: 2000, crop: 'limit' }],
      },
      (err, result) => {
        if (err) return reject(err);
        resolve({ url: result.secure_url, publicId: result.public_id });
      }
    );
    stream.end(buffer);
  });
}

// Xóa nhiều ảnh, bỏ qua lỗi từng ảnh: ảnh mồ côi trên Cloudinary không đáng để làm hỏng
// thao tác của admin (sản phẩm đã lưu/xóa xong trong DB).
export async function deleteImages(publicIds = []) {
  const ids = [...new Set(publicIds)].filter(isOwnPublicId);
  if (!ids.length || !isCloudinaryEnabled()) return;
  const results = await Promise.allSettled(
    ids.map((id) => client().uploader.destroy(id, { resource_type: 'image' }))
  );
  results.forEach((r, i) => {
    if (r.status === 'rejected' && env.nodeEnv !== 'test') {
      console.error(`Không xóa được ảnh Cloudinary ${ids[i]}:`, r.reason?.message);
    }
  });
}

import mongoose from 'mongoose';
import { env } from '../config/env.js';

// Transaction của MongoDB chỉ chạy trên replica set (Atlas luôn là replica set).
// MongoDB standalone (Docker ở máy dev) không hỗ trợ -> code đặt / hủy đơn tự hoàn lại khi lỗi.

// Kết quả kiểm tra theo từng kết nối (test đổi kết nối giữa chừng)
const supportCache = new WeakMap();

export async function supportsTransactions() {
  if (env.mongoTransactions === 'off') return false;
  const client = mongoose.connection.getClient();
  if (supportCache.has(client)) return supportCache.get(client);
  let ok = false;
  try {
    const hello = await mongoose.connection.db.admin().command({ hello: 1 });
    // setName: replica set; msg "isdbgrid": mongos (sharded cluster)
    ok = Boolean(hello.setName || hello.msg === 'isdbgrid');
  } catch {
    ok = false;
  }
  supportCache.set(client, ok);
  return ok;
}

/**
 * Chạy fn(session) trong transaction: mọi lệnh dùng session cùng thành công hoặc cùng bị hủy.
 * Driver tự chạy lại fn khi gặp lỗi tạm thời (vd. 2 transaction sửa cùng một sản phẩm),
 * nên fn phải chạy lại được từ đầu (không giữ trạng thái bên ngoài).
 */
export async function runInTransaction(fn) {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}

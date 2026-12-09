// Nhập dữ liệu mẫu: danh mục, thương hiệu, ~40 sản phẩm có biến thể.
// Dùng: npm run seed              -> thêm/cập nhật theo slug (chạy lại an toàn)
//       npm run seed -- --reset   -> XÓA toàn bộ sản phẩm, danh mục, thương hiệu rồi seed lại
import { connectDB, disconnectDB } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import { seedCatalog } from './seed-catalog.js';
import { TAGS, isStorefrontConfigured, notifyStorefront } from '../src/services/catalog/storefront.service.js';

const reset = process.argv.includes('--reset');

if (reset && env.nodeEnv === 'production') {
  console.error('Không chạy --reset trên production.');
  process.exit(1);
}

try {
  await connectDB();
  const result = await seedCatalog({ reset });
  console.log(
    `OK: ${result.categories} danh mục, ${result.brands} thương hiệu, ` +
      `${result.products.total} sản phẩm (tạo mới ${result.products.created}, cập nhật ${result.products.updated})`
  );
  // Báo trang khách xóa cache một lần cho cả đợt seed
  if (isStorefrontConfigured()) {
    const r = await notifyStorefront(TAGS.all);
    console.log(r.ok ? 'Đã báo trang khách cập nhật' : 'Không báo được trang khách (sẽ tự cập nhật sau khoảng 1 phút)');
  }
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
} finally {
  await disconnectDB();
}

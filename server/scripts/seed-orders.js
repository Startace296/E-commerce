// Khách và đơn hàng MẪU cho trang tổng quan admin (xem scripts/seed-orders-data.js).
// Dùng: npm run seed:orders             -> tạo lại khách + đơn mẫu (12 tháng gần nhất)
//       npm run seed:orders -- --remove -> xóa toàn bộ khách + đơn mẫu
// Không đụng tới tồn kho / số đã bán của sản phẩm, không đụng tới khách và đơn thật.
import { connectDB, disconnectDB } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import { removeSampleOrders, seedSampleOrders, SAMPLE_DOMAIN } from './seed-orders-data.js';

const remove = process.argv.includes('--remove');

if (!remove && env.nodeEnv === 'production') {
  console.error('Không tạo đơn hàng mẫu trên production.');
  process.exit(1);
}

try {
  await connectDB();
  if (remove) {
    const r = await removeSampleOrders();
    console.log(`Đã xóa ${r.customers} khách mẫu (@${SAMPLE_DOMAIN}) và ${r.orders} đơn của họ`);
  } else {
    const r = await seedSampleOrders();
    console.log(`OK: ${r.customers} khách mẫu (@${SAMPLE_DOMAIN}), ${r.orders} đơn trong 12 tháng gần nhất`);
  }
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
} finally {
  await disconnectDB();
}

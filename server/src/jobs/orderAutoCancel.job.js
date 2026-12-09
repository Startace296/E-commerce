import { env } from '../config/env.js';
import User from '../models/auth/User.js';
import { autoCancelStaleOrders } from '../services/order/order.service.js';
import { sendOrderCancelledEmail } from '../services/mail/orderMail.service.js';
import { TAGS, notifyStorefront } from '../services/catalog/storefront.service.js';

const MIN = 60 * 1000;
const FIRST_RUN_DELAY_MS = 30 * 1000;

/**
 * Tự hủy đơn "Chờ xác nhận" quá ORDER_AUTO_CANCEL_HOURS giờ (hoàn kho, báo trang khách, gửi email).
 * Chạy lần đầu sau 30 giây (server khởi động lại thì xử lý luôn đơn đã quá hạn), sau đó mỗi
 * intervalMinutes phút. Không chạy chồng; lỗi chỉ ghi log. Chạy nhiều instance cùng lúc vẫn an
 * toàn: mỗi đơn hủy có điều kiện "còn Chờ xác nhận", chỉ một instance hủy được.
 */
export function startOrderAutoCancelJob({
  afterHours = env.orderAutoCancel.afterHours,
  intervalMinutes = env.orderAutoCancel.intervalMinutes,
  logger = console,
  firstRunDelayMs = FIRST_RUN_DELAY_MS,
} = {}) {
  if (!afterHours || !intervalMinutes) return null;

  let running = false;
  const runOnce = async () => {
    if (running) return null;
    running = true;
    try {
      const cancelled = await autoCancelStaleOrders({ afterHours });
      if (cancelled.length) {
        await notifyStorefront(TAGS.product);
        const users = await User.find({ _id: { $in: cancelled.map((o) => o.user) } }, { name: 1, email: 1 }).lean();
        const byId = new Map(users.map((u) => [String(u._id), u]));
        await Promise.all(cancelled.map((o) => sendOrderCancelledEmail(o, byId.get(String(o.user)))));
        logger.log(`[order-auto-cancel] đã hủy ${cancelled.length} đơn quá ${afterHours} giờ chưa xác nhận`);
      }
      return cancelled;
    } catch (err) {
      logger.error(`[order-auto-cancel] ${err.message}`);
      return null;
    } finally {
      running = false;
    }
  };

  const first = setTimeout(runOnce, firstRunDelayMs);
  const timer = setInterval(runOnce, intervalMinutes * MIN);
  first.unref();
  timer.unref();
  return {
    runOnce,
    stop: () => {
      clearTimeout(first);
      clearInterval(timer);
    },
  };
}

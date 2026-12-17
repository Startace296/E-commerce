import nodemailer from 'nodemailer';
import { env } from '../../config/env.js';
import { logger, maskEmail } from '../../utils/logger.js';
import { reportError } from '../../utils/monitoring.js';

// Gửi email qua SMTP. Chưa cấu hình SMTP_HOST thì không gửi (chỉ ghi log): mọi chức năng
// khác vẫn chạy. Gửi lỗi không bao giờ ném ra ngoài (đặt hàng không được hỏng vì email).

let transporter = null;

export const isMailConfigured = () => Boolean(env.mail.host);

function getTransporter() {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.mail.host,
      port: env.mail.port,
      secure: env.mail.secure,
      auth: env.mail.user ? { user: env.mail.user, pass: env.mail.pass } : undefined,
      // Không để request treo lâu nếu SMTP chậm
      connectionTimeout: 10_000,
      socketTimeout: 15_000,
    });
  }
  return transporter;
}

/** Dùng trong test: bỏ transporter đã tạo (đổi cấu hình giữa chừng) */
export function resetMailTransport() {
  transporter = null;
}

/**
 * @returns {{ ok: boolean, skipped?: boolean, messageId?: string, error?: string }}
 */
export async function sendMail({ to, subject, html, text }) {
  if (!to) return { ok: false, error: 'Thiếu địa chỉ nhận' };
  if (!isMailConfigured()) {
    logger.debug({ to: maskEmail(to), subject }, 'Chưa cấu hình SMTP, không gửi email');
    return { ok: false, skipped: true };
  }
  try {
    const info = await getTransporter().sendMail({ from: env.mail.from, to, subject, html, text });
    logger.info({ to: maskEmail(to), subject }, 'Đã gửi email');
    return { ok: true, messageId: info.messageId };
  } catch (err) {
    reportError(err, 'Gửi email thất bại', { area: 'email', to: maskEmail(to), subject }, { throttleKey: 'email' });
    return { ok: false, error: err.message };
  }
}

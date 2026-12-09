import nodemailer from 'nodemailer';
import { env } from '../../config/env.js';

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

const log = (msg) => env.nodeEnv !== 'test' && console.log(`[email] ${msg}`);

/**
 * @returns {{ ok: boolean, skipped?: boolean, messageId?: string, error?: string }}
 */
export async function sendMail({ to, subject, html, text }) {
  if (!to) return { ok: false, error: 'Thiếu địa chỉ nhận' };
  if (!isMailConfigured()) {
    log(`(chưa cấu hình SMTP, không gửi) tới ${to}: ${subject}`);
    return { ok: false, skipped: true };
  }
  try {
    const info = await getTransporter().sendMail({ from: env.mail.from, to, subject, html, text });
    log(`đã gửi tới ${to}: ${subject}`);
    return { ok: true, messageId: info.messageId };
  } catch (err) {
    log(`gửi tới ${to} thất bại: ${err.message}`);
    return { ok: false, error: err.message };
  }
}

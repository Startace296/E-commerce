import { env } from '../../config/env.js';
import { sendMail } from './mail.service.js';
import { escapeHtml, layout } from './mailLayout.js';

const button = (url, label) =>
  `<p style="margin:20px 0"><a href="${url}" style="background:#e11d48;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600">${label}</a></p>
    <p style="font-size:12px;color:#71717a">Nút không bấm được? Chép link này vào trình duyệt:<br><span style="word-break:break-all">${url}</span></p>`;

export function sendResetPasswordEmail(user, token, minutes) {
  const url = `${env.publicSiteUrl}/reset-password?token=${token}`;
  const ignore = 'Nếu bạn không yêu cầu, hãy bỏ qua email này. Mật khẩu của bạn vẫn giữ nguyên.';
  return sendMail({
    to: user.email,
    subject: 'Đặt lại mật khẩu Cosmetics Shop',
    html: layout(
      'Đặt lại mật khẩu',
      `<p>Chào ${escapeHtml(user.name)}, chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản của bạn.
      Link dưới đây dùng được một lần, trong ${minutes} phút.</p>
    ${button(url, 'Đặt lại mật khẩu')}
    <p style="font-size:14px">${ignore}</p>`
    ),
    text: `Chào ${user.name}, mở link sau để đặt lại mật khẩu (dùng một lần, trong ${minutes} phút):\n${url}\n\n${ignore}`,
  });
}

export function sendVerifyEmail(user, token, hours) {
  const url = `${env.publicSiteUrl}/verify-email?token=${token}`;
  const ignore = 'Nếu bạn không đăng ký tài khoản tại Cosmetics Shop, hãy bỏ qua email này và không bấm link.';
  return sendMail({
    to: user.email,
    subject: 'Xác thực email tài khoản Cosmetics Shop',
    html: layout(
      'Xác thực email của bạn',
      `<p>Chào ${escapeHtml(user.name)}, cảm ơn bạn đã đăng ký. Hãy xác thực email để đặt hàng và nhận thông tin đơn.
      Link có hạn trong ${hours} giờ.</p>
    ${button(url, 'Xác thực email')}
    <p style="font-size:14px">${ignore}</p>`
    ),
    text: `Chào ${user.name}, mở link sau để xác thực email (trong ${hours} giờ):\n${url}\n\n${ignore}`,
  });
}

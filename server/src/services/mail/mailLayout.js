// Khung HTML dùng chung cho mọi email. Dữ liệu người dùng nhập phải qua escapeHtml.

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

export function layout(title, body) {
  return `<!doctype html><html lang="vi"><body style="margin:0;background:#fafafa;font-family:Arial,Helvetica,sans-serif;color:#18181b">
  <div style="max-width:560px;margin:0 auto;padding:24px">
    <p style="font-size:18px;font-weight:700;color:#e11d48;margin:0 0 16px">Cosmetics Shop</p>
    <div style="background:#fff;border:1px solid #e4e4e7;border-radius:12px;padding:24px">
      <h1 style="font-size:20px;margin:0 0 12px">${title}</h1>
      ${body}
    </div>
    <p style="font-size:12px;color:#a1a1aa;margin-top:16px">Email tự động, vui lòng không trả lời email này.</p>
  </div></body></html>`;
}

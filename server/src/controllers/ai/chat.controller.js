import { env } from '../../config/env.js';
import AppError from '../../utils/AppError.js';
import { getAiStatus, getProvider } from '../../services/ai/provider.js';
import { runChat } from '../../services/ai/chat.service.js';
import { logger } from '../../utils/logger.js';
import { reportError } from '../../utils/monitoring.js';

// Trả lời qua SSE (Server-Sent Events): chữ hiện dần thay vì chờ 3-5 giây mới thấy cả câu.
// Mỗi sự kiện: "event: <loại>\ndata: <JSON>\n\n"
//   text     { text }            một mẩu chữ
//   tool     { name, label }     đang gọi tool (hiện "Đang tìm sản phẩm...")
//   products { products }        thẻ sản phẩm (dữ liệu thật)
//   done     { rounds }          xong
//   error    { message, status } lỗi sau khi đã bắt đầu stream
// Lỗi phát hiện được trước khi stream (AI tắt, Ollama chưa chạy, đang bận, dữ liệu sai, rate limit)
// trả JSON + status code như các API khác.

// Khoảng cách gửi dòng giữ kết nối (object để test chỉnh nhỏ lại)
export const sseConfig = { heartbeatMs: 15_000 };

const TOOL_LABELS = {
  search_products: 'Đang tìm sản phẩm...',
  get_product: 'Đang xem chi tiết sản phẩm...',
};

// Số câu đang xử lý (1 process). Chạy nhiều instance thì mỗi instance đếm riêng.
let running = 0;
export const runningChats = () => running;

export async function status(req, res) {
  const s = await getAiStatus();
  res.json({ enabled: s.enabled, ready: s.ready });
}

export async function chat(req, res) {
  getProvider();
  if (running >= env.ai.maxConcurrent) {
    throw new AppError('Trợ lý đang bận trả lời khách khác, bạn thử lại sau vài giây nhé.', 429);
  }
  // Giữ chỗ ngay (trước mọi await), không thì 2 request cùng lúc đều lọt qua bước kiểm tra trên
  running++;
  try {
    // Kiểm tra nhanh Ollama trước khi mở stream, để lỗi phổ biến nhất (chưa bật Ollama / chưa tải
    // model) trả về đúng 503 thay vì một sự kiện error giữa chừng
    const s = await getAiStatus();
    if (!s.ready) throw new AppError('Trợ lý AI đang bảo trì, bạn thử lại sau nhé.', 503);
    await stream(req, res);
  } finally {
    running--;
  }
}

async function stream(req, res) {
  const controller = new AbortController();
  // Khách đóng tab / bấm dừng: hủy luôn request tới model (đỡ tốn GPU)
  res.on('close', () => {
    if (!res.writableEnded) controller.abort(new DOMException('Khách đã ngắt kết nối', 'AbortError'));
  });

  res.status(200).set({
    'Content-Type': 'text/event-stream; charset=utf-8',
    // no-transform: không để proxy / middleware nén (gzip) gom cả câu rồi mới gửi
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no', // nginx: không đệm
  });
  res.flushHeaders();

  const send = (type, data) => {
    if (!res.writableEnded) res.write(`event: ${type}\ndata: ${JSON.stringify(data)}\n\n`);
  };
  // Lần đầu nạp model có thể mất 40-100 giây không có chữ nào: gửi dòng chú thích định kỳ
  // để proxy (Next.js, nginx) không tưởng kết nối chết mà cắt
  const heartbeat = setInterval(() => {
    if (!res.writableEnded) res.write(': ping\n\n');
  }, sseConfig.heartbeatMs);

  try {
    await runChat({
      messages: req.body.messages,
      ctx: { user: req.user ? { id: String(req.user._id), name: req.user.name } : null },
      signal: controller.signal,
      onEvent: (e) => {
        if (e.type === 'text') send('text', { text: e.text });
        else if (e.type === 'tool') send('tool', { name: e.name, label: TOOL_LABELS[e.name] || 'Đang xử lý...' });
        else if (e.type === 'products') send('products', { products: e.products });
        else if (e.type === 'done') send('done', { rounds: e.rounds });
      },
    });
  } catch (err) {
    if (!controller.signal.aborted) {
      const known = err instanceof AppError;
      if (!known) reportError(err, 'Trợ lý AI lỗi khi trả lời', { area: 'ai' });
      else logger.warn({ reason: err.message, status: err.statusCode }, 'Trợ lý AI không trả lời được');
      send('error', {
        message: known ? err.message : 'Trợ lý gặp lỗi, bạn thử lại sau nhé.',
        status: known ? err.statusCode : 500,
      });
    }
  } finally {
    clearInterval(heartbeat);
    res.end();
  }
}

import crypto from 'node:crypto';
import { env } from '../../config/env.js';
import AppError from '../../utils/AppError.js';
import { reportError } from '../../utils/monitoring.js';

// Gọi API MoMo (v2): tạo thanh toán, tra cứu, hoàn tiền; ký và kiểm tra chữ ký HMAC-SHA256.
// Tài liệu: https://developers.momo.vn (One-time payment: "payWithMethod").
// Bọc riêng một module: phần còn lại của app không phụ thuộc chi tiết MoMo, test chỉ cần giả fetch.

const TIMEOUT_MS = 15_000;
// payWithMethod: trang MoMo cho khách chọn ví MoMo, thẻ ATM nội địa hoặc thẻ quốc tế
export const REQUEST_TYPE = 'payWithMethod';
// Giới hạn số tiền một giao dịch của MoMo
export const MIN_AMOUNT = 1_000;
export const MAX_AMOUNT = 50_000_000;

export function isMomoEnabled() {
  const { partnerCode, accessKey, secretKey } = env.momo;
  return Boolean(partnerCode && accessKey && secretKey);
}

export const ipnUrl = () => env.momo.ipnUrl || `${env.publicSiteUrl}/api/payments/momo/ipn`;
export const redirectUrl = () => `${env.publicSiteUrl}/checkout/momo-return`;

export function sign(raw) {
  return crypto.createHmac('sha256', env.momo.secretKey).update(raw).digest('hex');
}

// Chuỗi ký: các trường theo đúng thứ tự MoMo quy định, dạng key=value nối bằng &
const rawOf = (keys, data) => keys.map((k) => `${k}=${data[k] ?? ''}`).join('&');

// So sánh chữ ký thời gian hằng (không để lộ thông tin qua thời gian so sánh)
function sameSignature(a, b) {
  const x = Buffer.from(String(a ?? ''), 'utf8');
  const y = Buffer.from(String(b ?? ''), 'utf8');
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

// Kết quả MoMo gửi về (IPN và khi chuyển khách quay lại trang shop)
const RESULT_KEYS = [
  'accessKey',
  'amount',
  'extraData',
  'message',
  'orderId',
  'orderInfo',
  'orderType',
  'partnerCode',
  'payType',
  'requestId',
  'responseTime',
  'resultCode',
  'transId',
];

/** Kết quả thanh toán MoMo gửi về có đúng do MoMo ký (bằng secretKey của shop) không */
export function verifyResult(params = {}) {
  if (!params || typeof params.signature !== 'string') return false;
  if (params.partnerCode !== env.momo.partnerCode) return false;
  return sameSignature(sign(rawOf(RESULT_KEYS, { ...params, accessKey: env.momo.accessKey })), params.signature);
}

async function post(path, body) {
  let res;
  try {
    res = await fetch(`${env.momo.endpoint}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    reportError(err, 'Không gọi được API MoMo', { area: 'momo', api: path }, { throttleKey: 'momo-network' });
    throw new AppError('Không kết nối được tới MoMo. Vui lòng thử lại sau.', 502);
  }
  const data = await res.json().catch(() => null);
  if (!data) {
    const err = new AppError('MoMo trả về dữ liệu không hợp lệ', 502);
    reportError(err, 'MoMo trả về dữ liệu không đọc được', { area: 'momo', api: path, status: res.status }, { throttleKey: 'momo-response' });
    throw err;
  }
  return data;
}

/**
 * Tạo yêu cầu thanh toán -> { payUrl, deeplink, qrCodeUrl }.
 * orderId / requestId phải duy nhất mỗi lần tạo (khách thanh toán lại thì tạo orderId mới).
 */
export async function createPayment({ orderId, requestId, amount, orderInfo, extraData = '', expireMinutes }) {
  const { partnerCode, accessKey } = env.momo;
  const data = {
    accessKey,
    amount,
    extraData,
    ipnUrl: ipnUrl(),
    orderId,
    orderInfo,
    partnerCode,
    redirectUrl: redirectUrl(),
    requestId,
    requestType: REQUEST_TYPE,
  };
  const signature = sign(
    rawOf(['accessKey', 'amount', 'extraData', 'ipnUrl', 'orderId', 'orderInfo', 'partnerCode', 'redirectUrl', 'requestId', 'requestType'], data)
  );
  const { accessKey: _omit, ...body } = data;
  const res = await post('/v2/gateway/api/create', {
    ...body,
    partnerName: 'Cosmetics Shop',
    storeId: 'CosmeticsShop',
    lang: 'vi',
    autoCapture: true,
    ...(expireMinutes && { orderExpireTime: expireMinutes }),
    signature,
  });
  if (res.resultCode !== 0 || !res.payUrl) {
    const err = new AppError(`MoMo từ chối tạo thanh toán: ${res.message || `mã lỗi ${res.resultCode}`}`, 502);
    reportError(err, 'MoMo từ chối tạo thanh toán', { area: 'momo', orderId, resultCode: res.resultCode }, { throttleKey: `momo-create-${res.resultCode}` });
    throw err;
  }
  return { payUrl: res.payUrl, deeplink: res.deeplink ?? null, qrCodeUrl: res.qrCodeUrl ?? null };
}

/** Tra cứu trạng thái giao dịch (khi không nhận được IPN) -> dữ liệu MoMo trả về (có resultCode, transId) */
export async function queryPayment({ orderId, requestId }) {
  const { partnerCode, accessKey } = env.momo;
  const signature = sign(rawOf(['accessKey', 'orderId', 'partnerCode', 'requestId'], { accessKey, orderId, partnerCode, requestId }));
  return post('/v2/gateway/api/query', { partnerCode, requestId, orderId, lang: 'vi', signature });
}

/**
 * Hoàn tiền toàn bộ giao dịch. orderId / requestId của lệnh hoàn tiền là mã MỚI (không phải mã thanh toán).
 * @returns {{ ok: boolean, transId?: number, message: string }}
 */
export async function refundPayment({ orderId, requestId, amount, transId, description }) {
  const { partnerCode, accessKey } = env.momo;
  const data = { accessKey, amount, description, orderId, partnerCode, requestId, transId };
  const signature = sign(rawOf(['accessKey', 'amount', 'description', 'orderId', 'partnerCode', 'requestId', 'transId'], data));
  const res = await post('/v2/gateway/api/refund', {
    partnerCode,
    orderId,
    requestId,
    amount,
    transId,
    lang: 'vi',
    description,
    signature,
  });
  return { ok: res.resultCode === 0, transId: res.transId, message: res.message || `mã lỗi ${res.resultCode}` };
}

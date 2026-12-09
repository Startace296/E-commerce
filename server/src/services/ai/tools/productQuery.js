import { SKIN_TYPES } from '../../../models/catalog/Product.js';
import { normalizeText } from '../../../utils/search.js';
import { escapeRegex, slugify } from '../../../utils/slugify.js';

// Đọc tham số tool tìm sản phẩm do model gửi lên. Model nhỏ hay điền chưa đúng chỗ:
// nhét loại da / danh mục / giá vào từ khóa ("toner da nhạy cảm dưới 400k"), ghi loại da
// bằng chữ ("Da dầu") thay vì key, ghi giá dạng chuỗi ("400k", "1tr"). File này gỡ hết
// về bộ lọc chuẩn; phần chữ còn lại mới dùng làm từ khóa. Toàn hàm thuần, không gọi DB.

// ---------- Chuẩn hóa chữ ----------

// "Toner, da nhạy-cảm!" -> "toner da nhay cam": bỏ dấu, chữ thường, chỉ giữ chữ / số / khoảng trắng
export function normalize(text = '') {
  return normalizeText(text)
    .replace(/[^a-z0-9.,]+/g, ' ')
    // Chỉ giữ . , nằm giữa 2 chữ số (giá "400.000", "1,5tr"); "toner," -> "toner"
    .replace(/(?<!\d)[.,]|[.,](?!\d)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Tìm cụm từ trọn vẹn (không khớp "son" trong "sonic")
const phraseRegex = (phrase) => new RegExp(`(^|[^a-z0-9])${escapeRegex(phrase)}(?=$|[^a-z0-9])`);

function removePhrase(text, phrase) {
  return text.replace(new RegExp(phraseRegex(phrase).source, 'g'), '$1 ').replace(/\s+/g, ' ').trim();
}

// Trong danh sách [{ phrase, value }], lấy cụm xuất hiện sớm nhất trong câu;
// cùng vị trí thì lấy cụm dài hơn ("nuoc hoa hong" thắng "nuoc hoa").
function findEarliest(text, candidates) {
  let best = null;
  for (const c of candidates) {
    const m = phraseRegex(c.phrase).exec(text);
    if (!m) continue;
    const pos = m.index + m[1].length;
    if (!best || pos < best.pos || (pos === best.pos && c.phrase.length > best.phrase.length)) {
      best = { ...c, pos };
    }
  }
  return best;
}

// ---------- Loại da ----------

const SKIN_PHRASES = {
  dau: ['da dau', 'da nhon', 'oily'],
  kho: ['da kho', 'dry'],
  'hon-hop': ['da hon hop', 'hon hop', 'combination'],
  'nhay-cam': ['da nhay cam', 'nhay cam', 'de kich ung', 'sensitive'],
  thuong: ['da thuong', 'normal'],
};
const SKIN_CANDIDATES = Object.entries(SKIN_PHRASES).flatMap(([value, phrases]) =>
  phrases.map((phrase) => ({ phrase, value }))
);

// "dau" | "Da dầu" | "dầu" | "oily" -> "dau"; không hiểu -> null
export function parseSkinType(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  if (Object.hasOwn(SKIN_TYPES, value.trim())) return value.trim();
  const text = normalize(value);
  const found = findEarliest(text, SKIN_CANDIDATES);
  if (found) return found.value;
  // Chỉ ghi phần sau chữ "da": "dau", "kho", "nhay cam"...
  const bare = findEarliest(`da ${text}`, SKIN_CANDIDATES);
  return bare && bare.pos === 0 ? bare.value : null;
}

// ---------- Giá ----------

// "400k" -> 400000, "1tr" / "1 triệu" -> 1000000, "1.5tr" -> 1500000, "400.000đ" -> 400000.
// Số trần dưới 1000 hiểu là nghìn đồng (model hay ghi 400 cho "400k"). Không hiểu -> null.
export function parsePrice(value) {
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value <= 0) return null;
    return Math.round(value < 1000 ? value * 1000 : value);
  }
  if (typeof value !== 'string') return null;
  const m = /^(\d+(?:[.,]\d+)*)\s*(k|nghin|ngan|tr|trieu|cu|d|dong|vnd)?$/.exec(normalize(value));
  if (!m) return null;
  return moneyOf(m[1], m[2]);
}

function moneyOf(num, unit) {
  let n;
  if (unit === 'tr' || unit === 'trieu' || unit === 'cu') {
    n = Number(num.replace(',', '.')) * 1_000_000;
  } else if (unit === 'k' || unit === 'nghin' || unit === 'ngan') {
    n = Number(num.replace(',', '.')) * 1000;
  } else {
    n = Number(num.replace(/[.,]/g, ''));
    if (n < 1000) n *= 1000;
  }
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}

const MONEY = String.raw`(\d+(?:[.,]\d+)*)\s*(k|nghin|ngan|tr|trieu|cu|d|dong|vnd)?(?![a-z0-9%])`;
const PRICE_PATTERNS = [
  // "từ 200k đến 400k", "200k - 400k"
  { re: new RegExp(String.raw`(?:tu\s+)?${MONEY}\s*(?:den|toi|-)\s*${MONEY}`), range: true },
  { re: new RegExp(String.raw`(?:duoi|toi da|khong qua|re hon|it hon|<=?)\s*${MONEY}`), key: 'maxPrice' },
  { re: new RegExp(String.raw`(?:tren|hon|it nhat|>=?)\s*${MONEY}`), key: 'minPrice' },
  // "tầm 400k", "khoảng 400k", "giá 400k": hiểu là ngân sách tối đa
  { re: new RegExp(String.raw`(?:tam|khoang|gia|budget)\s*${MONEY}`), key: 'maxPrice' },
];

// Lấy khoảng giá ghi trong câu, trả về phần chữ đã bỏ cụm giá
export function extractPrice(text) {
  const out = { text };
  for (const p of PRICE_PATTERNS) {
    const m = p.re.exec(out.text);
    if (!m) continue;
    // Phải có đơn vị hoặc từ chỉ giá đứng trước: tránh hiểu nhầm "SPF50", "200ml"
    if (p.range) {
      if (!m[2] && !m[4]) continue;
      const a = moneyOf(m[1], m[2] || m[4]);
      const b = moneyOf(m[3], m[4] || m[2]);
      if (a && b) Object.assign(out, { minPrice: Math.min(a, b), maxPrice: Math.max(a, b) });
    } else if (out[p.key] === undefined) {
      const v = moneyOf(m[1], m[2]);
      if (v) out[p.key] = v;
    }
    out.text = out.text.replace(m[0], ' ').replace(/\s+/g, ' ').trim();
  }
  return out;
}

// ---------- Danh mục, thương hiệu ----------

// Cách gọi khác của các danh mục có sẵn (theo slug). Danh mục admin tự thêm vẫn tìm được
// theo tên của nó; danh mục trong bảng này mà không có trong DB thì bị bỏ qua.
export const CATEGORY_ALIASES = {
  'sua-rua-mat': ['sua rua mat', 'gel rua mat', 'rua mat', 'cleanser', 'srm'],
  'tay-trang': ['nuoc tay trang', 'dau tay trang', 'tay trang', 'micellar'],
  toner: ['toner', 'nuoc hoa hong', 'nuoc can bang'],
  serum: ['serum', 'tinh chat'],
  'kem-duong': ['kem duong am', 'kem duong', 'moisturizer'],
  'kem-chong-nang': ['kem chong nang', 'sua chong nang', 'gel chong nang', 'chong nang', 'kcn', 'sunscreen'],
  'son-moi': ['son moi', 'son kem', 'son tint', 'son thoi', 'son', 'lipstick'],
  'nuoc-hoa': ['nuoc hoa', 'perfume'],
  'cham-soc-toc': ['cham soc toc', 'dau goi', 'dau xa', 'toc', 'shampoo'],
};

function candidatesOf(docs, aliases = {}) {
  return docs.flatMap((doc) => {
    const phrases = new Set([normalize(doc.name), slugify(doc.slug).replace(/-/g, ' '), ...(aliases[doc.slug] || [])]);
    // "The Ordinary" -> cũng nhận "ordinary"
    for (const p of [...phrases]) if (p.startsWith('the ')) phrases.add(p.slice(4));
    return [...phrases].filter(Boolean).map((phrase) => ({ phrase, value: doc }));
  });
}

// ---------- Từ khóa ----------

// Từ không mang nghĩa tìm kiếm ("cho mình hỏi nên dùng loại nào")
const STOPWORDS = new Set(
  (
    'cho nen dung gi nao loai san pham sp minh toi tui em anh chi ban shop tim mua muon can co khong ko ' +
    'la va hay bi voi ve cua mot nhung cac gia re tot nhat phu hop hop giup duoc nhe a oi ha the thi ' +
    'tu van goi y de dang hien tai thich hang chinh vay ak ah oki ok xin chao hoi biet ' +
    'nay kia do no rat qua lam hon it nhieu sao da'
  ).split(' ')
);
const MAX_TERMS = 6;

export function keywordsOf(text) {
  const terms = [];
  for (const raw of normalize(text).split(' ')) {
    const w = raw.replace(/^[.,]+|[.,]+$/g, '');
    if (w.length < 2 || STOPWORDS.has(w) || /^\d+([.,]\d+)*$/.test(w) || terms.includes(w)) continue;
    terms.push(w);
    if (terms.length === MAX_TERMS) break;
  }
  return terms;
}

// ---------- Ghép lại ----------

/**
 * @param {object} args  tham số model gửi: { query, skinType, category, brand, minPrice, maxPrice }
 * @param {{ categories: Array<{_id,name,slug}>, brands: Array<{_id,name,slug}> }} refs  dữ liệu trong DB
 * @returns {{ skinType, category, brand, minPrice, maxPrice, terms: string[], notes: string[] }}
 */
export function parseSearchArgs(args = {}, { categories = [], brands = [] } = {}) {
  const notes = [];
  const out = { skinType: null, category: null, brand: null, minPrice: null, maxPrice: null, terms: [], notes };
  const categoryCandidates = candidatesOf(categories, CATEGORY_ALIASES);
  const brandCandidates = candidatesOf(brands);

  // 1. Tham số riêng do model điền
  if (args.skinType != null && args.skinType !== '') {
    out.skinType = parseSkinType(String(args.skinType));
    if (!out.skinType) notes.push(`Không hiểu loại da "${args.skinType}", đã bỏ qua`);
  }
  for (const [key, candidates] of [
    ['category', categoryCandidates],
    ['brand', brandCandidates],
  ]) {
    if (typeof args[key] !== 'string' || !args[key].trim()) continue;
    const found = findEarliest(normalize(args[key]), candidates);
    if (found) out[key] = found.value;
    else notes.push(`Cửa hàng không có ${key === 'category' ? 'danh mục' : 'thương hiệu'} "${args[key]}", đã bỏ qua`);
  }
  for (const key of ['minPrice', 'maxPrice']) {
    // 0 / "0": model điền cho đủ trường, nghĩa là không lọc
    if (args[key] == null || args[key] === '' || Number(args[key]) === 0) continue;
    out[key] = parsePrice(args[key]);
    if (out[key] === null) notes.push(`Không hiểu giá "${args[key]}", đã bỏ qua`);
  }

  // 2. Gỡ bộ lọc lẫn trong từ khóa (chỉ điền chỗ model bỏ trống)
  let text = normalize(typeof args.query === 'string' ? args.query : '');
  const skin = findEarliest(text, SKIN_CANDIDATES);
  if (skin) {
    out.skinType ??= skin.value;
    text = removePhrase(text, skin.phrase);
  }
  const price = extractPrice(text);
  text = price.text;
  out.minPrice ??= price.minPrice ?? null;
  out.maxPrice ??= price.maxPrice ?? null;
  for (const [key, candidates] of [
    ['category', categoryCandidates],
    ['brand', brandCandidates],
  ]) {
    const found = findEarliest(text, candidates);
    if (!found) continue;
    out[key] ??= found.value;
    text = removePhrase(text, found.phrase);
  }

  if (out.minPrice !== null && out.maxPrice !== null && out.minPrice > out.maxPrice) {
    [out.minPrice, out.maxPrice] = [out.maxPrice, out.minPrice];
  }
  // "tầm 400k" model hay gửi minPrice = maxPrice = 400000 (đúng 1 mức giá): hiểu là ngân sách tối đa
  if (out.minPrice !== null && out.minPrice === out.maxPrice) out.minPrice = null;
  out.terms = keywordsOf(text);
  // Đã lọc theo loại da thì bỏ chữ chỉ loại da còn sót trong từ khóa ("sữa rửa mặt dầu" + skinType dau):
  // giữ lại thì chỉ còn sản phẩm có chữ "dầu" trong tên, mất các sản phẩm khác cho da dầu
  if (out.skinType) {
    const skinWords = new Set(SKIN_PHRASES[out.skinType].flatMap((p) => p.split(' ')));
    out.terms = out.terms.filter((t) => !skinWords.has(t));
  }
  return out;
}

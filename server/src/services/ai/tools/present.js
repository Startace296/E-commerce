import { escapeRegex } from '../../../utils/slugify.js';
import { normalize } from './productQuery.js';

// Kết quả tool được dùng ở 2 nơi, mỗi nơi một dạng:
// - Gửi lại cho model: bỏ ảnh / link (model không cần, tốn token), giá viết sẵn "395.000đ"
//   (model nhỏ hay viết sai số lớn: 395000 -> "39.500đ").
// - Thẻ sản phẩm trên giao diện: lấy từ dữ liệu thật, không lấy từ chữ model viết.

export const formatPrice = (n) => `${Number(n).toLocaleString('vi-VN')}đ`;

function modelProduct(p) {
  const out = {
    slug: p.slug,
    name: p.name,
    brand: p.brand,
    category: p.category,
    price: p.priceTo ? `${formatPrice(p.priceFrom)} - ${formatPrice(p.priceTo)}` : formatPrice(p.priceFrom),
    skinTypes: p.skinTypes,
    variants: p.variants?.map((v) => ({
      name: v.name,
      price: formatPrice(v.price),
      ...(v.compareAtPrice ? { compareAtPrice: formatPrice(v.compareAtPrice) } : {}),
      ...(v.inStock === false ? { inStock: false } : {}),
    })),
  };
  if (p.rating) out.rating = `${p.rating.avg}/5 (${p.rating.count} đánh giá)`;
  for (const key of ['description', 'ingredients', 'usage']) if (p[key]) out[key] = p[key];
  return out;
}

// Nội dung tin nhắn "tool" gửi lại cho model (chuỗi JSON)
export function toModelContent(result) {
  if (!result.ok) return JSON.stringify({ error: result.error });
  const d = result.data;
  if (Array.isArray(d.products)) {
    const out = { ...d, products: d.products.map(modelProduct) };
    // Bỏ trường rỗng cho gọn
    out.appliedFilters = Object.fromEntries(Object.entries(d.appliedFilters || {}).filter(([, v]) => v !== undefined));
    return JSON.stringify(out);
  }
  if (d.slug) return JSON.stringify(modelProduct(d));
  return JSON.stringify(d);
}

// Khoảng giá các dung tích còn hàng (hết sạch thì tính mọi dung tích), cho thẻ từ get_product
function priceRange(variants = []) {
  const inStock = variants.filter((v) => v.inStock !== false);
  const prices = (inStock.length ? inStock : variants).map((v) => v.price);
  const [from, to] = [Math.min(...prices), Math.max(...prices)];
  return { priceFrom: from, priceTo: to !== from ? to : undefined };
}

// Thẻ sản phẩm cho giao diện từ 1 kết quả tool
export function toCards(result) {
  if (!result.ok) return [];
  const d = result.data;
  const list = Array.isArray(d.products) ? d.products : d.slug ? [d] : [];
  return list.map((p) => ({
    slug: p.slug,
    name: p.name,
    brand: p.brand,
    image: p.image,
    url: p.url,
    ...(p.priceFrom !== undefined ? { priceFrom: p.priceFrom, priceTo: p.priceTo } : priceRange(p.variants)),
    rating: p.rating,
  }));
}

// Từ trong tên quá chung, không dùng để nhận ra sản phẩm được nhắc tới. Có cả từ tiếng Anh trùng
// với tiếng Việt khi bỏ dấu: "The Ordinary" -> "the" trùng "có thể" -> "co the".
const GENERIC = new Set(
  (
    'sua rua mat gel kem serum toner nuoc tay trang duong chong nang son cho da dau kho nhay cam hon hop ' +
    'thuong tinh chat the and for with plus tao bot'
  ).split(' ')
);

// Các từ "có nghĩa" của tên + thương hiệu (bỏ từ chung như "sữa rửa mặt", "cho da dầu")
function wordsOf(card) {
  return new Set(
    normalize(`${card.name} ${card.brand || ''}`)
      .split(' ')
      .filter((w) => w.length >= 3 && !GENERIC.has(w))
  );
}
const hasWord = (text, w) => new RegExp(`\\b${escapeRegex(w)}\\b`).test(text);

/**
 * Chọn thẻ sản phẩm hiển thị kèm câu trả lời: các sản phẩm model có nhắc tới (theo thứ tự
 * xuất hiện trong kết quả tool). Model không nhắc sản phẩm nào -> hiện các sản phẩm tìm được.
 * Model hay viết tắt / đổi tên ("Sữa rửa mặt La Roche-Posay Effaclar" cho "Sữa rửa mặt tạo bọt
 * Effaclar cho da dầu mụn"), nên coi là có nhắc khi: khớp ít nhất nửa số từ của tên, hoặc khớp
 * một từ chỉ sản phẩm này có (không có ở sản phẩm khác trong kết quả), vd. "Effaclar".
 */
export function pickCards(cards, answer, { max = 5 } = {}) {
  const unique = [...new Map(cards.map((c) => [c.slug, c])).values()];
  const text = normalize(answer);
  const words = unique.map(wordsOf);
  const mentioned = unique.filter((c, i) => {
    const own = [...words[i]];
    if (!own.length) return text.includes(normalize(c.name));
    const hits = own.filter((w) => hasWord(text, w));
    if (hits.length / own.length >= 0.5) return true;
    return hits.some((w) => words.every((other, j) => j === i || !other.has(w)));
  });
  return (mentioned.length ? mentioned : unique).slice(0, max);
}

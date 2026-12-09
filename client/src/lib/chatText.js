// Chữ trợ lý AI viết -> các khối để hiển thị. Không dùng HTML thô (dangerouslySetInnerHTML):
// chỉ hiểu vài dạng markdown model hay viết (**đậm**, gạch đầu dòng, danh sách số).
// Link do model viết thì bỏ: model nhỏ hay bịa đường link (www.cosmetics-shop.com/...);
// link sản phẩm thật nằm ở thẻ sản phẩm (lấy từ dữ liệu server).

const MD_LINK = /\[([^\]\n]+)\]\(([^)\s]*)\)/g; // [chữ](link) -> chữ
const URL_LIKE =
  /(?:https?:\/\/|www\.)[^\s)\]]+|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|vn|net|org|shop|store|info|io)(?:\.[a-z]{2})?(?:\/[^\s)\]]*)?/gi;

export function stripLinks(text = "") {
  return text
    .replace(MD_LINK, "$1")
    .replace(URL_LIKE, "")
    .replace(/[ \t]*\((?:\s*)\)/g, "") // "( )" còn lại sau khi bỏ link
    .replace(/[ \t]+([,.!?:])/g, "$1")
    .replace(/[ \t]{2,}/g, " ");
}

// "Bạn thử **Gel bí đao** nhé" -> [{ text: "Bạn thử " }, { text: "Gel bí đao", bold: true }, { text: " nhé" }]
// Dấu ** chưa đóng (đang stream dở) thì hiện như chữ thường, không hiện dấu *.
export function parseInline(line) {
  const parts = [];
  const re = /\*\*([^*]+)\*\*/g;
  let last = 0;
  let m;
  while ((m = re.exec(line))) {
    if (m.index > last) parts.push({ text: line.slice(last, m.index) });
    parts.push({ text: m[1], bold: true });
    last = m.index + m[0].length;
  }
  if (last < line.length) parts.push({ text: line.slice(last) });
  return parts
    .map((p) => (p.bold ? p : { text: p.text.replace(/\*\*|(^|\s)\*(?=\s)/g, "$1") }))
    .filter((p) => p.text);
}

const BULLET = /^\s*(?:[-*•]|\d+[.)])\s+/;

/**
 * Tách chữ thành các khối: đoạn văn ({ type: "p", parts }) và danh sách ({ type: "ul", items: [parts] }).
 * Dòng trống ngăn đoạn; các dòng gạch đầu dòng liền nhau gộp thành 1 danh sách.
 */
export function toBlocks(text = "") {
  const blocks = [];
  for (const raw of stripLinks(text).split(/\r?\n/)) {
    const line = raw.replace(/^#{1,6}\s+/, "").trimEnd(); // tiêu đề "### ..." -> chữ thường
    if (!line.trim()) continue;
    if (BULLET.test(line)) {
      const item = parseInline(line.replace(BULLET, ""));
      const prev = blocks.at(-1);
      if (prev?.type === "ul") prev.items.push(item);
      else blocks.push({ type: "ul", items: [item] });
    } else {
      blocks.push({ type: "p", parts: parseInline(line.trim()) });
    }
  }
  return blocks;
}

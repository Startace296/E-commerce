import { describe, expect, it } from "vitest";
import { parseInline, stripLinks, toBlocks } from "@/lib/chatText";

describe("stripLinks: bỏ link model tự viết", () => {
  it.each([
    ["Xem tại www.cosmetics-shop.com/san-pham nhé.", "Xem tại nhé."],
    ["Link: https://shop.vn/a?b=1 .", "Link:."],
    ["Xem [Gel bí đao](https://cosmetics-shop.com/gel) nhé", "Xem Gel bí đao nhé"],
    ["Mua ở cosmetics-shop.com.vn nhé", "Mua ở nhé"],
    ["Chi tiết (https://x.com/y) ở thẻ bên dưới", "Chi tiết ở thẻ bên dưới"],
  ])("%s", (input, expected) => {
    expect(stripLinks(input)).toBe(expected);
  });

  it("không đụng giá tiền, dung tích, tên sản phẩm có dấu chấm", () => {
    const text = "Giá 175.000đ (140ml), Niacinamide 10% + Zinc 1%, B5+.";
    expect(stripLinks(text)).toBe(text);
  });
});

describe("parseInline", () => {
  it("**đậm**", () => {
    expect(parseInline("Bạn thử **Gel bí đao** nhé")).toEqual([
      { text: "Bạn thử " },
      { text: "Gel bí đao", bold: true },
      { text: " nhé" },
    ]);
  });

  it("dấu ** chưa đóng (đang stream dở) -> không hiện dấu *", () => {
    expect(parseInline("Bạn thử **Gel bí")).toEqual([{ text: "Bạn thử Gel bí" }]);
  });
});

describe("toBlocks", () => {
  it("đoạn văn + danh sách gạch đầu dòng / số, bỏ dòng trống, tiêu đề #", () => {
    const text = "### Gợi ý\nMình gợi ý:\n\n- **Gel bí đao**: 175.000đ\n* Toner: 345.000đ\n1. Serum\n\nChúc bạn da đẹp!";
    expect(toBlocks(text)).toEqual([
      { type: "p", parts: [{ text: "Gợi ý" }] },
      { type: "p", parts: [{ text: "Mình gợi ý:" }] },
      {
        type: "ul",
        items: [
          [{ text: "Gel bí đao", bold: true }, { text: ": 175.000đ" }],
          [{ text: "Toner: 345.000đ" }],
          [{ text: "Serum" }],
        ],
      },
      { type: "p", parts: [{ text: "Chúc bạn da đẹp!" }] },
    ]);
  });

  it("chữ rỗng -> không có khối", () => {
    expect(toBlocks("")).toEqual([]);
    expect(toBlocks("\n\n  \n")).toEqual([]);
  });
});

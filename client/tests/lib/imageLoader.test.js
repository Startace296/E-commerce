import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import imageLoader, { canTransform, cloudinaryUrl } from "@/lib/imageLoader";
import CatalogImage from "@/components/ui/CatalogImage";

const CLD = "https://res.cloudinary.com/demo/image/upload/v1712/cosmetics-shop/abc.jpg";
const PH = "https://placehold.co/800x800/fde2e4/9d174d/png?text=Serum";

describe("imageLoader", () => {
  it("Cloudinary: chèn đổi cỡ + nén + định dạng tự động ngay sau /upload/", () => {
    expect(imageLoader({ src: CLD, width: 640, quality: 75 })).toBe(
      "https://res.cloudinary.com/demo/image/upload/c_limit,w_640,q_auto,f_auto/v1712/cosmetics-shop/abc.jpg"
    );
  });

  it("Cloudinary: mỗi bề rộng một URL khác nhau (cho srcset)", () => {
    const urls = [256, 640, 1080].map((width) => imageLoader({ src: CLD, width }));
    expect(new Set(urls).size).toBe(3);
  });

  it("Cloudinary: chỉ chèn 1 lần, kể cả khi đường dẫn có chữ /upload/ lần nữa", () => {
    const src = "https://res.cloudinary.com/demo/image/upload/v1/shop/upload/x.jpg";
    expect(cloudinaryUrl(src, 100)).toBe("https://res.cloudinary.com/demo/image/upload/c_limit,w_100,q_auto,f_auto/v1/shop/upload/x.jpg");
  });

  it("placehold.co (ảnh seed): đổi cỡ giữ tỉ lệ, không phóng to quá ảnh gốc, giữ màu và chữ", () => {
    expect(imageLoader({ src: PH, width: 384 })).toBe("https://placehold.co/384x384/fde2e4/9d174d/png?text=Serum");
    expect(imageLoader({ src: PH, width: 3840 })).toBe("https://placehold.co/800x800/fde2e4/9d174d/png?text=Serum");
    expect(imageLoader({ src: "https://placehold.co/800x400/png", width: 200 })).toBe("https://placehold.co/200x100/png");
  });

  it("URL khác (blob:, host lạ, video Cloudinary): trả nguyên", () => {
    for (const src of ["blob:http://localhost/x", "https://example.com/a.jpg", "https://res.cloudinary.com/demo/video/upload/v1/a.mp4"]) {
      expect(canTransform(src)).toBe(false);
      expect(imageLoader({ src, width: 100 })).toBe(src);
    }
    expect(canTransform(CLD)).toBe(true);
    expect(canTransform(PH)).toBe(true);
    expect(canTransform(undefined)).toBe(false);
  });
});

describe("CatalogImage", () => {
  it("ảnh Cloudinary: src và srcset đều là URL Cloudinary đã đổi cỡ, lazy load", () => {
    render(<CatalogImage src={CLD} alt="Serum" width={200} height={200} />);
    const img = screen.getByAltText("Serum");
    expect(img.getAttribute("src")).toContain("/upload/c_limit,w_");
    const srcset = img.getAttribute("srcset");
    expect(srcset).toMatch(/c_limit,w_256,q_auto,f_auto.* 1x/);
    expect(srcset).toMatch(/c_limit,w_640,q_auto,f_auto.* 2x/);
    expect(srcset).not.toContain("/_next/image");
    expect(img).toHaveAttribute("loading", "lazy");
  });

  it("fill + sizes: srcset theo bề rộng", () => {
    render(
      <div style={{ position: "relative" }}>
        <CatalogImage src={CLD} alt="Ảnh" fill sizes="44px" />
      </div>
    );
    const img = screen.getByAltText("Ảnh");
    expect(img).toHaveAttribute("sizes", "44px");
    expect(img.getAttribute("srcset")).toMatch(/w_\d+,q_auto,f_auto\/v1712\/cosmetics-shop\/abc\.jpg \d+w/);
  });

  it("URL không đổi cỡ được -> hiện nguyên ảnh, không qua /_next/image", () => {
    render(<CatalogImage src="https://example.com/a.jpg" alt="Ngoài" width={50} height={50} />);
    const img = screen.getByAltText("Ngoài");
    expect(img).toHaveAttribute("src", "https://example.com/a.jpg");
    expect(img).not.toHaveAttribute("srcset");
  });

  it("không có src -> không render gì", () => {
    const { container } = render(<CatalogImage src="" alt="x" width={10} height={10} />);
    expect(container).toBeEmptyDOMElement();
  });
});

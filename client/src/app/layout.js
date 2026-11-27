import { Be_Vietnam_Pro } from "next/font/google";
import "./globals.css";
import Header from "@/components/layout/Header";
import AuthInitializer from "@/components/auth/AuthInitializer";
import CartSync from "@/components/cart/CartSync";

const beVietnam = Be_Vietnam_Pro({
  variable: "--font-be-vietnam",
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
});

export const metadata = {
  title: {
    default: "Cosmetics Shop - Mỹ phẩm chính hãng",
    template: "%s | Cosmetics Shop",
  },
  description: "Cửa hàng mỹ phẩm chính hãng: chăm sóc da, trang điểm, nước hoa.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="vi" className={`${beVietnam.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <AuthInitializer />
        <CartSync />
        <Header />
        {children}
      </body>
    </html>
  );
}

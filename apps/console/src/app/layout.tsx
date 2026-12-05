import type { Metadata } from "next";
import { Noto_Sans_KR, Noto_Serif_KR } from "next/font/google";
import { AuthProvider } from "@/lib/auth";
import "./globals.css";

const sans = Noto_Sans_KR({ subsets: ["latin"], weight: ["400", "500", "700", "800"], variable: "--font-noto-sans", display: "swap" });
const serif = Noto_Serif_KR({ subsets: ["latin"], weight: ["700"], variable: "--font-noto-serif", display: "swap" });

export const metadata: Metadata = {
  title: { default: "솥담 콘솔", template: "%s · 솥담 콘솔" },
  description: "솥담 크리에이터·사업자 스튜디오와 슈퍼 마스터 콘솔",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" className={`${sans.variable} ${serif.variable}`}>
      <body>
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}

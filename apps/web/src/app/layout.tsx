import type { Metadata, Viewport } from "next";
import { Noto_Sans_KR, Noto_Serif_KR } from "next/font/google";
import "./globals.css";
import { Providers } from "./providers";
import { Nav } from "@/components/Nav";
import { Footer } from "@/components/Footer";
import { SITE_URL } from "@/lib/config";

const sans = Noto_Sans_KR({ subsets: ["latin"], weight: ["400", "500", "700", "800"], variable: "--font-noto-sans", display: "swap" });
const serif = Noto_Serif_KR({ subsets: ["latin"], weight: ["700"], variable: "--font-noto-serif", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "솥담 — 세계 레시피를 우리 집 부엌에서", template: "%s | 솥담" },
  description: "나라별 집밥부터 파인다이닝, 빵과 과자, 발효와 전통주 빚기까지. 초등학생도 혼자 끝까지 만들 수 있게 한 단계씩 알려 줘요.",
  applicationName: "솥담",
  openGraph: { type: "website", siteName: "솥담", locale: "ko_KR" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fbfaf7" },
    { media: "(prefers-color-scheme: dark)", color: "#0f1311" },
  ],
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" className={`${sans.variable} ${serif.variable}`}>
      <body className="min-h-dvh">
        <Providers>
          <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-[14px] focus:bg-paper focus:p-3">본문으로 건너뛰기</a>
          <Nav />
          {/* 넓은 화면에서는 왼쪽 사이드바 폭만큼 비운다(Nav가 --sidebar-w를 정한다) */}
          <div className="lg:pl-[var(--sidebar-w,248px)] lg:transition-[padding] lg:duration-200">
            <div id="main">{children}</div>
            <Footer />
          </div>
        </Providers>
      </body>
    </html>
  );
}

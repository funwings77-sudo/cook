import type { Metadata, Viewport } from "next";
import { Hind, Kanit, Noto_Color_Emoji, Noto_Sans_JP, Noto_Sans_KR, Noto_Sans_SC, Noto_Sans_TC, Roboto } from "next/font/google";
import "./globals.css";
import { Providers } from "./providers";
import { Nav } from "@/components/Nav";
import { Footer } from "@/components/Footer";
import { ScrollTop } from "@/components/ScrollTop";
import { SITE_URL } from "@/lib/config";
import { t, tk } from "@sotdam/shared";
import { serverI18n, serverLocale } from "@/lib/serverLocale";
import { brandName, ogLocale, TITLE_SEP } from "@/lib/localeShared";

// 한국어 글꼴(DESIGN §19): Noto Sans KR(SIL OFL) 가변 글꼴. Google 이 나눈 조각(unicode-range)을 직접 싣는다 — 보이는 글자 조각만 내려받는다
const notoKr = Noto_Sans_KR({ subsets: ["latin"], weight: "variable", variable: "--font-noto-kr", display: "swap" });
// 언어별 글꼴(DESIGN §19.4): 그 언어에서 가장 많이 쓰는 웹폰트. preload 를 끄고 @font-face 만 두어
// 그 언어 화면(<html lang>)에서 실제로 쓰일 때만 내려받는다 — 한국어 화면은 Noto Sans KR 만 받는다.
// Roboto 는 한국어 화면의 영문 · 숫자에도 쓰므로 라틴 조각은 미리 받는다
const roboto = Roboto({ subsets: ["latin"], weight: "variable", variable: "--font-roboto", display: "swap" });
const notoJp = Noto_Sans_JP({ subsets: ["latin"], weight: "variable", variable: "--font-noto-jp", display: "swap", preload: false });
const notoSc = Noto_Sans_SC({ subsets: ["latin"], weight: "variable", variable: "--font-noto-sc", display: "swap", preload: false });
const notoTc = Noto_Sans_TC({ subsets: ["latin"], weight: "variable", variable: "--font-noto-tc", display: "swap", preload: false });
const kanit = Kanit({ subsets: ["thai", "latin"], weight: ["400", "500", "600", "700"], variable: "--font-kanit", display: "swap", preload: false });
const hind = Hind({ subsets: ["devanagari", "latin"], weight: ["400", "500", "600", "700"], variable: "--font-hind", display: "swap", preload: false });
const langFonts = [notoKr, roboto, notoJp, notoSc, notoTc, kanit, hind].map((f) => f.variable).join(" ");
// 국기 이모지: Windows 는 국기를 글자(KR)로 보여 준다 → 기기 이모지 글꼴 뒤에 Noto Color Emoji(SIL OFL)를 둔다.
// unicode-range 로 나뉘어 있어 기기 글꼴에 없는 글자(주로 국기)의 조각만 내려받는다.
const emoji = Noto_Color_Emoji({ subsets: ["emoji"], weight: "400", variable: "--font-noto-emoji", display: "swap", preload: false });

export async function generateMetadata(): Promise<Metadata> {
  const { locale, st } = await serverI18n();
  const brand = brandName(locale);
  return {
    metadataBase: new URL(SITE_URL),
    title: { default: `${brand} — ${st(tk("세계 레시피를 우리 집 부엌에서"))}`, template: `%s${TITLE_SEP}${brand}` },
    description: st(tk("나라별 집밥부터 파인다이닝, 빵과 과자, 발효와 전통주 빚기까지. 초등학생도 혼자 끝까지 만들 수 있게 한 단계씩 알려 줘요.")),
    applicationName: brand,
    openGraph: { type: "website", siteName: brand, locale: ogLocale(locale) },
  };
}

export const viewport: Viewport = {
  themeColor: "#18130a",
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // 탭 제목·<html lang> 은 고른 언어(쿠키)로 — 본문은 브라우저에서 LocaleGate 가 바꾼다
  const locale = await serverLocale();
  return (
    <html lang={locale} className={`${emoji.variable} ${langFonts}`}>
      <body className="min-h-dvh">
        {/* 자바스크립트 없이도 사진이 보이게(서서히 나타나기는 스크립트가 켠다) */}
        <noscript><style>{".photo-in{opacity:1}"}</style></noscript>
        <Providers>
          {/* 화면 폭과 상관없이 가운데 폭 440px 기둥 하나(DESIGN §10.1, §11 유지) */}
          <div className="app-col">
            <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-paper focus:p-3">{t("본문으로 건너뛰기")}</a>
            <div id="main">{children}</div>
            <Footer />
            <ScrollTop />
            <Nav />
          </div>
        </Providers>
      </body>
    </html>
  );
}

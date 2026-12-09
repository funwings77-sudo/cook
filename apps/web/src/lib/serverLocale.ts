/**
 * 서버에서 화면 언어 알기 + 메타데이터(제목·설명) 번역.
 *
 * @sotdam/shared 의 t()/setLocale() 은 모듈 전체가 한 언어를 쥐는 방식(브라우저용)이라 서버에서 부르면
 * 동시에 들어온 요청끼리 언어가 섞인다. 그래서 서버는 setLocale 을 절대 부르지 않고, 여기서 언어별 번역표를
 * 직접 불러 순수 함수로 번역한다(번역표는 바뀌지 않는 데이터라 모듈에 담아 둬도 요청끼리 안전하다).
 *
 * 쓰는 법(페이지·레이아웃의 generateMetadata):
 *   export async function generateMetadata(): Promise<Metadata> {
 *     return localeMeta({ title: tk(<한국어 제목>), description: tk(<한국어 설명>) });
 *   }
 *   또는 const { st } = await serverI18n();  title: st(tk(<한국어 {name}>), { name })
 * 글자는 꼭 tk(<따옴표 한국어 문자열>) 그대로 적는다 — tools/i18n/extract.mjs 가 t(…)/tk(…) 안의 글자만 모은다.
 *
 * cookies()/headers() 를 읽으므로 이걸 쓰는 경로는 요청마다 그린다(동적 렌더링).
 */
import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { isAppLocale, pickLocale, type AppLocale, type Messages } from "@sotdam/shared";
import { LOCALE_COOKIE } from "./localeShared";

// @sotdam/shared 는 "." 만 내보내고 번역표 불러오기(loaders)는 감춰 두었으므로 파일을 직접 가리킨다.
const loaders: Record<Exclude<AppLocale, "ko">, () => Promise<{ default: Messages }>> = {
  en: () => import("../../../../packages/shared/src/i18n/messages/en"),
  ja: () => import("../../../../packages/shared/src/i18n/messages/ja"),
  zh: () => import("../../../../packages/shared/src/i18n/messages/zh"),
  es: () => import("../../../../packages/shared/src/i18n/messages/es"),
  fr: () => import("../../../../packages/shared/src/i18n/messages/fr"),
  it: () => import("../../../../packages/shared/src/i18n/messages/it"),
  de: () => import("../../../../packages/shared/src/i18n/messages/de"),
  pt: () => import("../../../../packages/shared/src/i18n/messages/pt"),
  ru: () => import("../../../../packages/shared/src/i18n/messages/ru"),
  tr: () => import("../../../../packages/shared/src/i18n/messages/tr"),
  th: () => import("../../../../packages/shared/src/i18n/messages/th"),
  "zh-Hant": () => import("../../../../packages/shared/src/i18n/messages/zh-Hant"),
  hi: () => import("../../../../packages/shared/src/i18n/messages/hi"),
  fil: () => import("../../../../packages/shared/src/i18n/messages/fil"),
};

const cache = new Map<AppLocale, Promise<Messages>>();

/** 언어별 번역표(한국어는 빈 표 — 열쇠가 곧 한국어). 불러오기에 실패하면 빈 표(한국어로 보인다) */
export function serverMessages(l: AppLocale): Promise<Messages> {
  if (l === "ko") return Promise.resolve({});
  let p = cache.get(l);
  if (!p) {
    p = loaders[l]()
      .then((m) => m.default)
      .catch(() => {
        cache.delete(l);
        return {};
      });
    cache.set(l, p);
  }
  return p;
}

type Vars = Record<string, string | number | null | undefined>;

/** 순수 번역: messages[ko] ?? ko, {이름}은 vars 값으로 */
export function translateWith(messages: Messages, ko: string, vars?: Vars): string {
  const s = messages[ko] || ko;
  if (!vars) return s;
  return s.replace(/\{(\w+)\}/g, (m, k: string) => (vars[k] === undefined || vars[k] === null ? m : String(vars[k])));
}

/** Accept-Language("en-US,en;q=0.9,ko;q=0.8")를 선호 순서대로 */
function acceptLanguageTags(h: string | null): string[] {
  if (!h) return [];
  return h
    .split(",")
    .map((part, i) => {
      const [tag, ...params] = part.trim().split(";");
      const q = params.map((p) => p.trim()).find((p) => p.startsWith("q="));
      const w = q ? Number(q.slice(2)) : 1;
      return { tag: tag.trim(), w: Number.isFinite(w) ? w : 0, i };
    })
    .filter((x) => x.tag && x.tag !== "*" && x.w > 0)
    .sort((a, b) => b.w - a.w || a.i - b.i)
    .map((x) => x.tag);
}

/** 이 요청의 화면 언어: 쿠키(고른 언어) → Accept-Language → 한국어 */
export async function serverLocale(): Promise<AppLocale> {
  const saved = (await cookies()).get(LOCALE_COOKIE)?.value;
  if (isAppLocale(saved)) return saved;
  return pickLocale(acceptLanguageTags((await headers()).get("accept-language")));
}

/** 이 요청의 언어와 그 언어로 번역하는 st(ko, vars) */
export async function serverI18n(): Promise<{ locale: AppLocale; st: (ko: string, vars?: Vars) => string }> {
  const locale = await serverLocale();
  const messages = await serverMessages(locale);
  return { locale, st: (ko, vars) => translateWith(messages, ko, vars) };
}

/** 정해진 언어로 한 줄 번역(이미 locale 을 안 때) */
export async function translateFor(locale: AppLocale, ko: string, vars?: Vars): Promise<string> {
  return translateWith(await serverMessages(locale), ko, vars);
}

/**
 * 고정 글자 메타데이터를 이 요청의 언어로: title·description 은 tk(<한국어 문자열>)로 넘긴다.
 * 나머지 필드(robots 등)는 그대로 둔다.
 */
export async function localeMeta(m: Omit<Metadata, "title" | "description"> & { title?: string; description?: string }): Promise<Metadata> {
  const { st: tr } = await serverI18n();
  const { title, description, ...rest } = m;
  return {
    ...rest,
    ...(title !== undefined ? { title: tr(title) } : {}),
    ...(description !== undefined ? { description: tr(description) } : {}),
  };
}

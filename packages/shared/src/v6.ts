/**
 * v6 계약 — 공개 레시피 데이터(식약처 조리식품의 레시피 DB · 퍼블릭 도메인 세계 레시피) 적용.
 * 바꾸지 말 것: 꼭 필요하면 필드 추가만, FEATURES.md "v6 계약 변경 기록"에 한 줄.
 */
import type { RecipeDetail } from "./types";

/** 조리법(식약처 분류: 끓이기·볶기·찌기·굽기(오븐 포함)·튀기기·기타). 크리에이터 레시피는 비어 있을 수 있다. */
export type CookingMethod = "BOIL" | "STIR_FRY" | "STEAM" | "GRILL" | "FRY" | "OTHER";

/** 레시피 출처. 공개 레시피에만 있다(크리에이터 레시피는 없음). */
export interface RecipeSource {
  // 공공데이터 · 퍼블릭 도메인 · 자유 라이선스(CC BY-SA 등 — 화면에 라이선스를 꼭 보여 준다) · 솥담 작성(공공 자료의 팁·사실을 바탕으로 솥담이 쓴 레시피)
  kind: "PUBLIC_DATA" | "PUBLIC_DOMAIN" | "OPEN_LICENSE" | "SOTDAM";
  name: string; // 예: "식품의약품안전처 조리식품의 레시피 DB", "based.cooking"
  license: string;
  url: string;
  attribution?: string; // 표기 문구(출처 띠·출처 화면에 그대로)
  textLanguage?: string; // 번역하지 않은 원문 레시피의 본문 언어(예: "it"). 한국어 본문이면 없음
  translated?: boolean; // 영어 원문을 솥담이 번역한 레시피("퍼블릭 도메인 레시피를 솥담이 번역했어요")
  coverCredit?: CoverCredit; // 대표 사진이 '참고 사진'(같은 요리의 자유 라이선스 사진)일 때 — 저작자·라이선스를 꼭 함께 보여 준다
}

/** 참고 사진(위키미디어 공용)의 저작자·라이선스·원본 주소 */
export interface CoverCredit {
  author: string;
  license: string; // 예: "CC BY-SA 4.0", "Public domain"
  licenseUrl?: string;
  sourceUrl?: string; // 위키미디어 공용 파일 페이지 (AI 생성 이미지는 없음)
  site: string; // "Wikimedia Commons"
  match?: "SAME" | "SIMILAR" | "AI"; // 같은 요리 사진 · 비슷한 요리(dish) 사진 · AI로 만든 이미지
  dish?: string; // SIMILAR 일 때 사진 속 요리 이름
}

/** 라이선스 이름(글 앞부분) → 그 라이선스 전문 주소. 레시피마다 다르므로 한 가지(CC BY-SA 4.0)로 고정하지 않는다. 모르면 undefined */
export function licenseLink(license: string | null | undefined): string | undefined {
  const s = license ?? "";
  const cc = s.match(/^CC (BY(?:-SA)?) (\d\.\d)/);
  if (cc) return `https://creativecommons.org/licenses/${cc[1].toLowerCase()}/${cc[2]}/deed.ko`;
  if (s.startsWith("Open Government Licence v3.0")) return "https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/";
  if (s.includes("PDL1.0")) return "https://www.digital.go.jp/resources/open_data/public_data_license_v1.0";
  if (s.includes("OGDL-Taiwan")) return "https://data.gov.tw/license";
  return undefined;
}

/** 번역 레시피의 원문('원문 보기') */
export interface RecipeOriginal {
  language: string; // "en"
  title: string;
  ingredients: string[]; // 원문 재료 줄
  steps: string[];
}

/** GET /credits/recipes — '사진·레시피 출처' 화면의 레시피 출처 묶음 */
export interface RecipeCredit {
  kind: RecipeSource["kind"];
  name: string;
  license: string;
  url: string;
  attribution: string;
  count: number; // 공개 중인 레시피 수
}

/** GET /master/public-import — 마스터 콘솔 '공개 레시피 가져오기' 현황 */
export interface PublicImportStatus {
  sources: {
    key: string; // MFDS · BASED · DANMUNZ · KFI · MAFF · RDA · MAFRA · USDA · WIKIBOOKS …
    kind: RecipeSource["kind"];
    name: string;
    license: string;
    url: string;
    input: number; // 원본 수
    kept: number; // 변환해 남긴 수
    droppedDuplicates: number; // 중복이라 뺀 수
    skipped: Record<string, number>; // 이유별(DISTILLATION · NO_TRANSLATION · TRANSLATOR_SKIP · NO_STEPS …)
    inDb: number;
    published: number;
    hidden: number;
  }[];
  dropped: { id: string; keptId: string; title: string }[]; // 중복으로 뺀 것(남긴 쪽 id)
  skipped: { id: string; reason: string }[];
  lastRun?: {
    startedAt: string; finishedAt: string;
    created: number; updated: number; unchanged: number; removed: number; failed: number; durationMs: number;
    failures: { id: string; reason: string }[]; // 예: SAFETY(안전 규칙), NO_STEPS
  };
  candidates: { name: string; count: number; sampleRecipeIds: number[]; nowMatched: boolean }[]; // 새 재료 후보 상위 100(자동 추가 안 함)
  candidateTotal: number;
}

/** 요리 모드 '두 언어로 보기·읽어 주기': 단계·준비물을 한 언어로. steps·needs는 본문과 같은 순서·같은 수(needs가 비면 그 단계 준비물은 짝이 없음) */
export interface RecipeText {
  lang: string;
  source: "CONTENT" | "AI" | "ORIGINAL"; // CONTENT: 저장된 한국어 본문 · AI: AI 번역(화면에 'AI 번역' 표시) · ORIGINAL: 레시피에 든 원문(originalText — 서버는 주지 않는다)
  title: string;
  steps: { text: string; needs: string[]; timerLabel?: string | null }[];
  // 레시피 화면 전체 번역(예전 저장본에는 없을 수 있다) — 재료는 본문과 같은 순서·같은 수
  summary?: string | null;
  ingredients?: { name: string; note?: string | null }[];
  tips?: string[];
  creatorName?: string | null;
}

/** 레시피 본문에 번역을 덧입힌다(분량·사진·번호 등 나머지는 그대로). 수가 맞지 않는 칸은 본문을 둔다 */
/**
 * 레시피 내용(제목·재료·단계…)을 화면 언어로 자동 번역해 보여 줄지. 2026-12-09 사용자 결정: 지금은 번역하지 않고 원문 그대로 —
 * 화면 글자(버튼·메뉴)만 고른 언어로. 미리 번역을 넣으면 true 로 바꾼다(서버 PretranslatedTextImporter · api.recipes.text 는 그대로 둠).
 */
export const RECIPE_AUTO_TRANSLATE = false;

export function withRecipeText(r: RecipeDetail, x: RecipeText | null | undefined): RecipeDetail {
  if (!x || x.source !== "AI") return r;
  const steps = x.steps.length === r.steps.length
    ? r.steps.map((s, i) => ({ ...s, text: x.steps[i].text || s.text,
        needs: x.steps[i].needs?.length === s.needs?.length ? x.steps[i].needs : s.needs,
        timerLabel: x.steps[i].timerLabel || s.timerLabel }))
    : r.steps;
  const ings = x.ingredients && x.ingredients.length === r.ingredients.length
    ? r.ingredients.map((g, i) => ({ ...g, name: x.ingredients![i].name || g.name, note: x.ingredients![i].note ?? g.note }))
    : r.ingredients;
  const tips = x.tips && r.tips && x.tips.length === r.tips.length ? x.tips : r.tips;
  return {
    ...r, title: x.title || r.title, summary: x.summary || r.summary, steps, ingredients: ings, tips,
    creator: r.creator && x.creatorName ? { ...r.creator, displayName: x.creatorName } : r.creator,
  };
}

/** 요리 나라 → 그 나라 말(화면 언어 안에서). 모르면 원문 언어, 그것도 없으면 한국어 */
const COUNTRY_LANG: Record<string, string> = {
  KR: "ko", KP: "ko", JP: "ja", CN: "zh", TW: "zh-Hant", HK: "zh-Hant", MO: "zh-Hant", SG: "zh", IN: "hi", PH: "fil",
  US: "en", GB: "en", IE: "en", AU: "en", NZ: "en", CA: "en", ZA: "en",
  IT: "it", SM: "it", FR: "fr", BE: "fr", MC: "fr", DE: "de", AT: "de", CH: "de",
  ES: "es", MX: "es", AR: "es", CO: "es", PE: "es", CL: "es", VE: "es", CU: "es", EC: "es", GT: "es", BO: "es", UY: "es", PY: "es", DO: "es", PR: "es", SV: "es", HN: "es", NI: "es", CR: "es", PA: "es",
  PT: "pt", BR: "pt", AO: "pt", MZ: "pt", RU: "ru", BY: "ru", KZ: "ru", TR: "tr", TH: "th",
};
export function countryLanguage(country: string | null | undefined, originalLanguage?: string | null): string {
  return COUNTRY_LANG[(country ?? "").toUpperCase()] ?? originalLanguage ?? "ko";
}

/**
 * 원문 단계가 우리 단계와 한 칸도 밀리지 않고 짝이 맞는 자료(주소 앞부분). 2026-12-25 에 낱말 짝으로 전부 재어 확인했다.
 * 단계 수만 같다고 넣지 않는다: USDA · HowToCook 일부는 수가 같아도 내용이 밀려 있어 엉뚱한 원문이 나온다.
 */
const ALIGNED_SOURCES = ["pub-jp-maff-", "pub-jp-mafftrad-", "pub-wb-", "pub-wd-based-", "pub-us-nhlbi-", "pub-doc-cn-2-"];
/** 위 자료 가운데 수는 같지만 짝이 밀린 것 */
const MISALIGNED = new Set(["pub-wd-based-pumpkin-flatbread", "pub-wd-based-apple-chicken"]);

/**
 * 원본(출처)이 있는 '실물 레시피'인지. 화면은 이것만 보지 않고, 사람이 단계 사진을 올린 레시피까지 더한
 * showsAsWritten(cookPlan.ts)으로 정한다(DESIGN §22.1).
 */
export const isRealRecipe = (r: { source?: RecipeSource | null }): boolean => !!r.source && r.source.kind !== "SOTDAM";

/** 원문 한 단계에서 화면에 필요 없는 표시(앞 번호 · 마크다운 · 태그)를 뗀다 */
const cleanOriginal = (s: string) => s.replace(/<\/?[a-z][^>]*>/gi, " ").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/\*\*|`/g, "")
  .replace(/^\s*\d{1,2}[.．、)]\s+/, "").replace(/\s+/g, " ").trim();

/** 번역 없이 원문을 요리하기 단계 글로 쓸 수 있으면 그 글. 말이 다르거나 단계의 짝이 확실하지 않으면 undefined */
export function originalText(r: { slug: string; steps: unknown[]; original?: RecipeOriginal | null; locked?: boolean }, lang: string): RecipeText | undefined {
  const o = r.original;
  if (!o || r.locked || o.language !== lang || !o.steps?.length || o.steps.length !== r.steps.length) return undefined;
  if (MISALIGNED.has(r.slug) || !ALIGNED_SOURCES.some((p) => r.slug.startsWith(p))) return undefined;
  const steps = o.steps.map((s) => ({ text: cleanOriginal(s), needs: [] }));
  return steps.every((s) => s.text) ? { lang, source: "ORIGINAL", title: o.title, steps } : undefined;
}

/** 본문(제목 · 재료 · 단계)의 언어. 번역하지 않은 원문 레시피만 한국어가 아니다 */
export const bodyLanguage = (r: { source?: RecipeSource | null }): string => r.source?.textLanguage ?? "ko";

type Tr = (key: string, vars?: Record<string, string | number>) => string;

/** 대표 사진 표시 이름: 같은 요리 '참고 사진' · '비슷한 요리 사진' · 'AI 생성 이미지' */
export function coverLabel(c: CoverCredit, t: Tr): string {
  return c.match === "AI" ? t("AI 생성 이미지") : c.match === "SIMILAR" ? t("비슷한 요리 사진") : t("참고 사진");
}

/** 대표 사진 설명 한 줄 */
export function coverNote(c: CoverCredit, t: Tr): string {
  if (c.match === "AI") return t("실제 사진이 아니라 AI로 만든 이미지예요");
  if (c.match === "SIMILAR") return c.dish ? t("비슷한 요리({dish})의 사진이에요", { dish: c.dish }) : t("비슷한 요리의 사진이에요");
  return t("같은 요리의 참고 사진이에요");
}

/** 요리 모드 마지막 단계의 사진 글: 비슷한 요리 · AI 이미지를 완성 모습이라고 하지 않는다 */
export function doneCaption(c: CoverCredit | null | undefined, t: Tr): string {
  return c && (c.match === "SIMILAR" || c.match === "AI") ? coverNote(c, t) : t("이렇게 되면 완성이에요");
}

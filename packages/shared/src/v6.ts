/**
 * v6 계약 — 공개 레시피 데이터(식약처 조리식품의 레시피 DB · 퍼블릭 도메인 세계 레시피) 적용.
 * 바꾸지 말 것: 꼭 필요하면 필드 추가만, FEATURES.md "v6 계약 변경 기록"에 한 줄.
 */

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
  translated?: boolean; // 영어 원문을 솥담이 번역한 레시피("퍼블릭 도메인 레시피를 솥담이 번역했어요")
  coverCredit?: CoverCredit; // 대표 사진이 '참고 사진'(같은 요리의 자유 라이선스 사진)일 때 — 저작자·라이선스를 꼭 함께 보여 준다
}

/** 참고 사진(위키미디어 공용)의 저작자·라이선스·원본 주소 */
export interface CoverCredit {
  author: string;
  license: string; // 예: "CC BY-SA 4.0", "Public domain"
  licenseUrl?: string;
  sourceUrl: string; // 위키미디어 공용 파일 페이지
  site: string; // "Wikimedia Commons"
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
  source: "CONTENT" | "AI"; // CONTENT: 저장된 한국어 본문 · AI: AI 번역(화면에 'AI 번역' 표시)
  title: string;
  steps: { text: string; needs: string[] }[];
}

/** 요리 나라 → 그 나라 말(화면 언어 12개 안에서). 모르면 원문 언어, 그것도 없으면 한국어 */
const COUNTRY_LANG: Record<string, string> = {
  KR: "ko", KP: "ko", JP: "ja", CN: "zh", TW: "zh", HK: "zh", SG: "zh",
  US: "en", GB: "en", IE: "en", AU: "en", NZ: "en", CA: "en", ZA: "en",
  IT: "it", SM: "it", FR: "fr", BE: "fr", MC: "fr", DE: "de", AT: "de", CH: "de",
  ES: "es", MX: "es", AR: "es", CO: "es", PE: "es", CL: "es", VE: "es", CU: "es", EC: "es", GT: "es", BO: "es", UY: "es", PY: "es", DO: "es", PR: "es", SV: "es", HN: "es", NI: "es", CR: "es", PA: "es",
  PT: "pt", BR: "pt", AO: "pt", MZ: "pt", RU: "ru", BY: "ru", KZ: "ru", TR: "tr", TH: "th",
};
export function countryLanguage(country: string | null | undefined, originalLanguage?: string | null): string {
  return COUNTRY_LANG[(country ?? "").toUpperCase()] ?? originalLanguage ?? "ko";
}

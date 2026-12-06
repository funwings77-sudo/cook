/**
 * v6 계약 — 공개 레시피 데이터(식약처 조리식품의 레시피 DB · 퍼블릭 도메인 세계 레시피) 적용.
 * 바꾸지 말 것: 꼭 필요하면 필드 추가만, FEATURES.md "v6 계약 변경 기록"에 한 줄.
 */

/** 조리법(식약처 분류: 끓이기·볶기·찌기·굽기(오븐 포함)·튀기기·기타). 크리에이터 레시피는 비어 있을 수 있다. */
export type CookingMethod = "BOIL" | "STIR_FRY" | "STEAM" | "GRILL" | "FRY" | "OTHER";

/** 레시피 출처. 공개 레시피에만 있다(크리에이터 레시피는 없음). */
export interface RecipeSource {
  kind: "PUBLIC_DATA" | "PUBLIC_DOMAIN" | "SOTDAM"; // 공공데이터 · 퍼블릭 도메인 · 솥담 작성(공공 자료의 팁·사실을 바탕으로 솥담이 쓴 레시피)
  name: string; // 예: "식품의약품안전처 조리식품의 레시피 DB", "based.cooking"
  license: string;
  url: string;
  attribution?: string; // 표기 문구(출처 띠·출처 화면에 그대로)
  translated?: boolean; // 영어 원문을 솥담이 번역한 레시피("퍼블릭 도메인 레시피를 솥담이 번역했어요")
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
    key: "MFDS" | "BASED" | "DANMUNZ";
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

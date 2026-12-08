/**
 * v5 계약 — "지금 만들 수 있는 요리" 정밀 분석.
 * 냉장고·냉동실·실온 재료와 양념을 고르거나 적으면, 레시피마다 재료를 하나씩 맞춰 보고
 * (같은 재료·다른 이름·같은 종류·대체 재료·기본 양념) 바로 / 조금만 사면 / 장보기 세 묶음으로 보여 준다.
 * 바꾸지 말 것: 꼭 필요하면 필드 추가만, FEATURES.md "계약 변경 기록"에 한 줄.
 */
import type { Allergen, Category, Diet, RecipeCard } from "./types";
import { tk } from "./i18n";

/** 재료를 두는 곳 — 양념(SEASONING)은 가중치가 낮고, 기본 양념은 '있다고 보기'를 고를 수 있다. */
export type PantryZone = "FRIDGE" | "FREEZER" | "ROOM" | "SEASONING";

export interface PantryEntry {
  name: string; // 사용자가 적은 그대로(또는 고른 재료 이름)
  slug?: string; // 재료 사전에서 알아본 재료
  zone: PantryZone;
  qty?: number; // 선택: 양을 적으면 '양이 충분한지'까지 본다
  unit?: "g" | "kg" | "ml" | "L" | "개" | "큰술" | "작은술" | "컵" | "줌" | "모" | "대" | "쪽";
  bestBefore?: string; // YYYY-MM-DD, 기한이 가까우면 그 재료를 쓰는 요리를 앞에
}

/** 재료 입력 도우미: 적은 말을 재료 사전으로 알아본 결과(오타·다른 이름·외국어 포함) */
export interface PantryRecognize {
  input: string;
  slug?: string;
  name?: string; // 표준 이름
  zone: PantryZone; // 재료 종류로 추정한 두는 곳(바꿀 수 있음)
  confidence: number; // 0~1
  candidates: { slug: string; name: string }[]; // 애매하면 최대 5개
}

/** 레시피 안에서 그 재료의 무게 — 주재료가 빠지면 '만들 수 있음'이 안 된다 */
export type IngredientRole = "MAIN" | "SUB" | "SEASONING" | "GARNISH" | "OPTIONAL";
export type MatchStatus = "HAVE" | "SUBSTITUTE" | "STAPLE" | "MISSING";
export type MatchVia = "EXACT" | "ALIAS" | "GROUP" | "SUBSTITUTE" | "STAPLE";

export interface IngredientMatch {
  name: string; // 레시피의 재료 이름
  amountText?: string; // 레시피 양("200g", "1큰술")
  role: IngredientRole;
  status: MatchStatus;
  via?: MatchVia;
  matchedWith?: string; // 내가 가진 재료 중 맞춘 것
  substitute?: { name: string; ratio: string; note: string }; // SUBSTITUTE일 때 바꾸는 법
  enough?: boolean | null; // 양을 적었을 때만 true/false, 모르면 null
  expiringSoon?: boolean; // 맞춘 내 재료가 3일 안에 기한
  priceKrw?: number; // MISSING일 때 사야 할 양의 예상 값(추정)
}

export type CookableTier = "READY" | "ALMOST" | "SHOPPING";

export interface CookableRecipe {
  recipe: RecipeCard;
  tier: CookableTier; // READY: 빠진 것 없음(대체·기본 양념 포함) / ALMOST: 주재료는 있고 1~2개만 사면 됨 / SHOPPING: 그 밖
  score: number; // 0~100, 아래 점수 규칙
  mainCoverage: number; // 주재료 중 가진 비율 0~1
  counts: { have: number; substitute: number; staple: number; missing: number; total: number };
  ingredients: IngredientMatch[]; // 레시피 순서 그대로
  missingCostKrw?: number; // 빠진 재료를 살 때 예상 값(추정)
  usesExpiring: string[]; // 곧 기한인 내 재료 중 이 요리에 쓰는 것
  reason: string; // 쉬운 말 한 줄. 예: "주재료가 모두 있고, 생크림 대신 우유+버터를 쓰면 돼요"
  reasonParts?: CookableReasonParts; // reason의 재료(다른 언어 화면은 이걸로 문장을 만든다)
}

/** reason 문장의 재료. code: READY · READY_SUBS(대체해서 주재료 모두) · ALMOST · SHOPPING */
export interface CookableReasonParts {
  code: "READY" | "READY_SUBS" | "ALMOST" | "SHOPPING" | string;
  missing?: string[]; // ALMOST: 빠진 재료 전부, SHOPPING: 빠진 주재료(없으면 전부)
  missingAmounts?: string[]; // missing과 같은 순서의 양(모호하면 "")
  missingCount?: number;
  mainTotal?: number;
  mainCovered?: number;
  subFrom?: string | null;
  subTo?: string | null;
  moreSubs?: number;
  shortOf?: string | null;
  expiring?: string[];
}

export interface CookableQuery {
  items?: PantryEntry[]; // 비면 로그인 사용자의 저장된 냉장고(+재고)를 쓴다
  useSaved?: boolean; // items와 저장된 냉장고를 합칠지(기본 true, 로그인일 때)
  includeInventory?: boolean; // 내 재고(v4 재고)도 넣을지(기본 true)
  assumeBasics?: boolean; // 기본 양념(소금·후추·물·설탕·식용유·간장)은 있다고 볼지(기본 true)
  allowSubstitutes?: boolean; // 대체 재료로 맞추기(기본 true)
  maxMissing?: number; // ALMOST로 칠 빠진 재료 수 상한(기본 2, 최대 5)
  servings?: number; // 인원 — 양 비교와 예상 값에 반영
  maxMinutes?: number;
  category?: Category;
  country?: string;
  diets?: Diet[];
  allergenFree?: Allergen[];
  exclude?: string[]; // 빼고 싶은 재료
  limit?: number; // 묶음마다 최대 개수(기본 20, 최대 50)
  course?: import("./types").Course; // v6 음식 종류
  cookingMethod?: import("./v6").CookingMethod; // v6 조리법
  source?: "PUBLIC" | "CREATOR"; // v6 출처
}

export interface CookableResult {
  recognized: PantryRecognize[]; // 입력을 어떻게 알아봤는지(사용자가 고칠 수 있게)
  unrecognized: string[]; // 사전에 없는 말(그래도 이름으로 맞춰 본다)
  ready: CookableRecipe[];
  almost: CookableRecipe[];
  shopping: CookableRecipe[];
  /** 이것만 사면 새로 만들 수 있는 요리가 가장 많이 늘어나는 재료 */
  bestBuys: { name: string; slug?: string; unlocks: number; recipeIds: number[]; priceKrw?: number }[];
  analyzedRecipes: number; // 살펴본 레시피 수
  basicsAssumed: string[]; // '있다고 본' 기본 양념
}

/**
 * 점수 규칙(서버·화면 설명 공통, docs/FEATURES.md v5):
 * 재료 무게 MAIN 5, SUB 3, SEASONING 1, GARNISH 0.5, OPTIONAL 0(점수 계산에서 뺌).
 * 맞춤 점수 HAVE 1, STAPLE 1, SUBSTITUTE 0.7, MISSING 0. 양이 부족하면(enough=false) 0.5배.
 * score = round(100 × Σ(무게×맞춤) / Σ무게) + 곧 기한 재료를 쓰면 +5(최대 100).
 * 주재료가 하나라도 MISSING이면 READY가 될 수 없다.
 */
export const COOKABLE_WEIGHTS = { MAIN: 5, SUB: 3, SEASONING: 1, GARNISH: 0.5, OPTIONAL: 0 } as const;
export const COOKABLE_MATCH = { HAVE: 1, STAPLE: 1, SUBSTITUTE: 0.7, MISSING: 0 } as const;
export const BASIC_SEASONINGS = [tk("소금"), tk("후추"), tk("물"), tk("설탕"), tk("식용유"), tk("간장")] as const;
/** 양념 고르기 화면에 보여 줄 흔한 양념(사전 slug와 이름으로 맞춘다) */
export const COMMON_SEASONINGS = [
  tk("소금"), tk("설탕"), tk("후추"), tk("간장"), tk("국간장"), tk("된장"), tk("고추장"), tk("고춧가루"), tk("식초"), tk("참기름"), tk("들기름"), tk("식용유"), tk("올리브유"),
  tk("다진 마늘"), tk("맛술"), tk("물엿"), tk("올리고당"), tk("굴소스"), tk("버터"), tk("케첩"), tk("마요네즈"), tk("머스터드"), tk("꿀"), tk("카레 가루"), tk("깨"),
] as const;

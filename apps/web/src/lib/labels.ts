import type { CookingMethod, FlavorTag, InventoryCategory, InventoryItem, LiveSession, TastingKind, TesterApplication, TesterCampaignStatus } from "@sotdam/shared";
import { localized, t } from "@sotdam/shared";
import type {
  Aisle, Allergen, BatchKind, Board, Course, Diet, Employment, GuideType, IngredientGroup, JobApplication, JobRole, MealSlot,
} from "@sotdam/shared";

/** v3 화면에서 쓰는 쉬운 한국어 이름표. 화면마다 따로 적지 않도록 한곳에 둔다. */

/** 식약처 알레르기 표시 대상 19종 */
export const allergenLabel: Record<Allergen, string> = localized({
  EGG: "알류(달걀)", MILK: "우유", BUCKWHEAT: "메밀", PEANUT: "땅콩", SOY: "대두", WHEAT: "밀", MACKEREL: "고등어", CRAB: "게",
  SHRIMP: "새우", PORK: "돼지고기", PEACH: "복숭아", TOMATO: "토마토", SULFITE: "아황산류", WALNUT: "호두", CHICKEN: "닭고기",
  BEEF: "쇠고기", SQUID: "오징어", SHELLFISH: "조개류", PINE_NUT: "잣",
});
export const ALLERGENS = Object.keys(allergenLabel) as Allergen[];

export const dietLabel: Record<Diet, string> = localized({
  VEGAN: "비건", VEGETARIAN: "채식", PESCATARIAN: "해산물 채식", GLUTEN_FREE: "글루텐 없이", DAIRY_FREE: "유제품 없이", LOW_CARB: "저탄수",
});
export const DIETS = Object.keys(dietLabel) as Diet[];

export const courseLabel: Record<Course, string> = localized({
  RICE: "밥", NOODLE: "면", MAIN: "메인 요리", SIDE: "반찬", SOUP: "국·찌개", SALAD: "샐러드", BREAD: "빵", DESSERT: "디저트",
  DRINK: "음료", SAUCE: "소스", PRESERVE: "저장 음식",
});
export const COURSES = Object.keys(courseLabel) as Course[];

export const aisleLabel: Record<Aisle, string> = localized({
  PRODUCE: "채소·과일", MEAT_SEAFOOD: "고기·해산물", DAIRY_EGG: "달걀·유제품", GRAIN_BAKERY: "곡물·빵", SEASONING: "양념",
  FROZEN: "냉동", DRINK_LIQUOR: "음료·술", ETC: "기타",
});
export const AISLES = Object.keys(aisleLabel) as Aisle[];

export const mealSlotLabel: Record<MealSlot, string> = localized({ BREAKFAST: "아침", LUNCH: "점심", DINNER: "저녁", SNACK: "간식" });
export const MEAL_SLOTS = Object.keys(mealSlotLabel) as MealSlot[];

export const guideTypeLabel: Record<GuideType, string> = localized({
  TECHNIQUE: "기법", INGREDIENT_PREP: "손질", FERMENT_BASICS: "발효 기초", FOLK_DRINK: "민속주 아카이브", SAFETY: "안전",
});
export const GUIDE_TYPES = Object.keys(guideTypeLabel) as GuideType[];

export const ingredientGroupLabel: Record<IngredientGroup, string> = localized({
  GRAIN: "곡물", VEGETABLE: "채소", FRUIT: "과일", MEAT: "고기", SEAFOOD: "해산물", DAIRY_EGG: "달걀·유제품", SOY_LEGUME: "콩",
  NUT_SEED: "견과·씨앗", SEASONING: "양념", OIL: "기름", FERMENT_STARTER: "발효 재료", LIQUOR_BASE: "술 재료", HERB_SPICE: "허브·향신료", OTHER: "기타",
});

export const boardLabel: Record<Board, string> = localized({ COOKING: "요리", BAKING: "제빵", FERMENT: "발효", GENERAL: "자유" });
export const BOARDS = Object.keys(boardLabel) as Board[];

export const batchKindLabel: Record<BatchKind, string> = localized({
  MAKGEOLLI: "막걸리", YAKJU: "약주", WINE: "과실주(와인)", MEAD: "꿀술(미드)", CIDER: "사과술(사이더)", BEER: "맥주", KOMBUCHA: "콤부차",
  KIMCHI: "김치", JANG: "장", SOURDOUGH_STARTER: "사워도우 스타터", BREAD: "빵 반죽", OTHER: "기타",
});
export const BATCH_KINDS = Object.keys(batchKindLabel) as BatchKind[];
/** 술 종류(비중·도수 기록이 의미 있는 것) */
export const GRAVITY_KINDS: BatchKind[] = ["MAKGEOLLI", "YAKJU", "WINE", "MEAD", "CIDER", "BEER", "KOMBUCHA"];

export const jobRoleLabel: Record<JobRole, string> = localized({
  COOK: "조리", PREP: "주방 보조", PASTRY: "제과", BAKER: "제빵", BREWER: "양조", SOMMELIER: "소믈리에", HALL: "홀", INSTRUCTOR: "강사", OTHER: "기타",
});
export const JOB_ROLES = Object.keys(jobRoleLabel) as JobRole[];
export const employmentLabel: Record<Employment, string> = localized({ FULL_TIME: "정규직", PART_TIME: "시간제", CONTRACT: "계약직", INTERN: "인턴" });
export const EMPLOYMENTS = Object.keys(employmentLabel) as Employment[];
export const applicationStatusLabel: Record<JobApplication["status"], string> = localized({
  SUBMITTED: "지원했어요", REVIEWING: "검토 중", INTERVIEW: "면접 안내", REJECTED: "이번엔 함께하지 못해요", HIRED: "합격",
});

export const badgeLabel = localized({ EXPERT: "전문가", CREATOR: "크리에이터", STAFF: "솥담" } as const);

/** 언어 코드 → 이름(재료 다국어 이름) */
export const langLabel: Record<string, string> = localized({
  en: "영어", ja: "일본어", zh: "중국어", fr: "프랑스어", it: "이탈리아어", es: "스페인어", de: "독일어", vi: "베트남어", th: "태국어", pt: "포르투갈어", ko: "한국어",
});

export const monthName = (m: number) => t("{m}월", { m });

// ───────── v4 ─────────

export const flavorLabel: Record<FlavorTag, string> = localized({
  SPICY: "매운맛", SALTY: "짠맛", OILY: "기름진 맛", SWEET: "단맛", SOUR: "신맛", UMAMI: "감칠맛", SMOKY: "불향", LIGHT: "산뜻함", RICH: "진한 맛",
});
export const inventoryCategoryLabel: Record<InventoryCategory, string> = localized({ BREWING: "양조", BAKING: "제빵", FERMENTING: "발효", GENERAL: "일반" });
export const INVENTORY_CATEGORIES = Object.keys(inventoryCategoryLabel) as InventoryCategory[];
export const INVENTORY_UNITS: InventoryItem["unit"][] = ["g", "kg", "ml", "L", "ea"];
export const unitLabel: Record<InventoryItem["unit"], string> = localized({ g: "g", kg: "kg", ml: "ml", L: "L", ea: "개" });

export const tastingKindLabel: Record<TastingKind, string> = localized({
  MAKGEOLLI: "막걸리", YAKJU: "약주", FRUIT_WINE: "과실주", WINE: "와인", BEER: "맥주", CIDER: "사과술", MEAD: "꿀술", KOMBUCHA: "콤부차",
  KIMCHI: "김치", JANG: "장", BREAD: "빵", OTHER: "기타",
});
export const TASTING_KINDS = Object.keys(tastingKindLabel) as TastingKind[];
/** 술 종류(성인 인증 사용자만 기록) */
export const ALCOHOL_TASTING_KINDS: TastingKind[] = ["MAKGEOLLI", "YAKJU", "FRUIT_WINE", "WINE", "BEER", "CIDER", "MEAD"];
export const tastingScoreLabel = localized({ sweet: "단맛", sour: "신맛", body: "무게감", fizz: "탄산", aroma: "향" } as const);

export const liveStatusLabel: Record<LiveSession["status"], string> = localized({ SCHEDULED: "예정", LIVE: "방송 중", ENDED: "끝남", CANCELED: "취소됨" });
export const liveAccessLabel: Record<LiveSession["access"], string> = localized({
  FREE: "무료", PURCHASED: "구매함", MASTER: "마스터 패스로 무료", CLASS_OWNER: "클래스 구매자 무료", CREATOR: "내 라이브", LOCKED: "결제 필요",
});
export const testerCampaignStatusLabel: Record<TesterCampaignStatus, string> = localized({ RECRUITING: "모집 중", SELECTED: "선정 끝", REVIEWING: "리뷰 기간", ENDED: "끝남" });
export const testerAppStatusLabel: Record<TesterApplication["status"], string> = localized({
  APPLIED: "지원했어요", SELECTED: "선정됐어요", NOT_SELECTED: "이번엔 선정되지 않았어요", REVIEWED: "리뷰 완료",
});
/** 술 배치 종류(레시피 공유·복사는 성인만) */
export const ALCOHOL_BATCH_KINDS: BatchKind[] = ["MAKGEOLLI", "YAKJU", "WINE", "MEAD", "CIDER", "BEER"];

// ───────── v6 ─────────

/** 조리법(식약처 분류). 거르기에는 '기타'를 빼고 다섯 가지만 보여 준다. */
export const cookingMethodLabel: Record<CookingMethod, string> = localized({ BOIL: "끓이기", STIR_FRY: "볶기", STEAM: "찌기", GRILL: "굽기", FRY: "튀기기", OTHER: "기타" });
export const COOKING_METHODS: CookingMethod[] = ["BOIL", "STIR_FRY", "STEAM", "GRILL", "FRY"];
/** 거르기에 먼저 보여 줄 음식 종류(식약처 분류와 겹치는 다섯 가지) */
export const MAIN_COURSES: Course[] = ["RICE", "SOUP", "SIDE", "MAIN", "DESSERT"];
/** 1인분 열량 상한 칩 */
export const KCAL_LIMITS = [300, 500, 700];
export const recipeSourceLabel: Record<"PUBLIC" | "CREATOR", string> = localized({ PUBLIC: "공개 레시피", CREATOR: "크리에이터" });

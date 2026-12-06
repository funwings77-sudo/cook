import type {
  Aisle, Allergen, BatchKind, Board, CookingMethod, Course, Diet, Employment, GuideType, IngredientGroup, JobApplication, JobRole, MealSlot,
} from "@sotdam/shared";
import { intlLocale, localized } from "@sotdam/shared";

/** v3 화면에서 쓰는 쉬운 한국어 이름표(웹과 같은 낱말). */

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
/** v6 조리법(식약처 분류). 거르기 칩에는 OTHER(기타)를 빼고 보여 준다. */
export const cookingMethodLabel: Record<CookingMethod, string> = localized({ BOIL: "끓이기", STIR_FRY: "볶기", STEAM: "찌기", GRILL: "굽기", FRY: "튀기기", OTHER: "기타" });
export const COOKING_METHODS: CookingMethod[] = ["BOIL", "STIR_FRY", "STEAM", "GRILL", "FRY"];
/** v6 음식 종류 칩(공개 레시피 분류와 맞춘 자주 쓰는 것 먼저) */
export const MAIN_COURSES: Course[] = ["RICE", "SOUP", "SIDE", "MAIN", "NOODLE", "DESSERT"];

export const aisleLabel: Record<Aisle, string> = localized({
  PRODUCE: "채소·과일", MEAT_SEAFOOD: "고기·해산물", DAIRY_EGG: "달걀·유제품", GRAIN_BAKERY: "곡물·빵", SEASONING: "양념",
  FROZEN: "냉동", DRINK_LIQUOR: "음료·술", ETC: "기타",
});
export const AISLES = Object.keys(aisleLabel) as Aisle[];

export const mealSlotLabel: Record<MealSlot, string> = localized({ BREAKFAST: "아침", LUNCH: "점심", DINNER: "저녁", SNACK: "간식" });
export const MEAL_SLOTS = Object.keys(mealSlotLabel) as MealSlot[];

export const guideTypeLabel: Record<GuideType, string> = localized({
  TECHNIQUE: "기법", INGREDIENT_PREP: "손질", FERMENT_BASICS: "발효 기초", FOLK_DRINK: "민속주", SAFETY: "안전",
});
export const GUIDE_TYPES = Object.keys(guideTypeLabel) as GuideType[];

export const ingredientGroupLabel: Record<IngredientGroup, string> = localized({
  GRAIN: "곡물", VEGETABLE: "채소", FRUIT: "과일", MEAT: "고기", SEAFOOD: "해산물", DAIRY_EGG: "달걀·유제품", SOY_LEGUME: "콩",
  NUT_SEED: "견과·씨앗", SEASONING: "양념", OIL: "기름", FERMENT_STARTER: "발효 재료", LIQUOR_BASE: "술 재료", HERB_SPICE: "허브·향신료", OTHER: "기타",
});

export const boardLabel: Record<Board, string> = localized({ COOKING: "요리", BAKING: "제빵", FERMENT: "발효", GENERAL: "자유" });
export const BOARDS = Object.keys(boardLabel) as Board[];

export const batchKindLabel: Record<BatchKind, string> = localized({
  MAKGEOLLI: "막걸리", YAKJU: "약주", WINE: "과실주", MEAD: "꿀술(미드)", CIDER: "사과술", BEER: "맥주", KOMBUCHA: "콤부차",
  KIMCHI: "김치", JANG: "장", SOURDOUGH_STARTER: "사워도우 스타터", BREAD: "빵 반죽", OTHER: "기타",
});
export const BATCH_KINDS = Object.keys(batchKindLabel) as BatchKind[];
/** 술 종류 — 성인 확인이 필요하고, 비중·도수 기록이 의미 있다. */
export const LIQUOR_KINDS: BatchKind[] = ["MAKGEOLLI", "YAKJU", "WINE", "MEAD", "CIDER", "BEER"];
export const GRAVITY_KINDS: BatchKind[] = [...LIQUOR_KINDS, "KOMBUCHA"];
export const batchEmoji = (k?: BatchKind) =>
  k === "SOURDOUGH_STARTER" || k === "BREAD" ? "🍞" : k === "KIMCHI" ? "🥬" : k === "JANG" ? "🫘" : k === "KOMBUCHA" ? "🍵" : k && LIQUOR_KINDS.includes(k) ? "🍶" : "🫙";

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

export const langLabel: Record<string, string> = localized({
  en: "영어", ja: "일본어", zh: "중국어", fr: "프랑스어", it: "이탈리아어", es: "스페인어", de: "독일어", vi: "베트남어", th: "태국어", pt: "포르투갈어", ko: "한국어",
});

/** 날짜 → "12월 5일 (토)" */
export const dayLabel = (iso: string, weekday = true) =>
  new Date(iso).toLocaleDateString(intlLocale(), weekday ? { month: "long", day: "numeric", weekday: "short" } : { month: "long", day: "numeric" });
export const dateTimeLabel = (iso: string) =>
  new Date(iso).toLocaleString(intlLocale(), { month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" });

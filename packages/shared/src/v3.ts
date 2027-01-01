/**
 * v3 계약 — 분석서 앱들의 장점 기능 전체(재료 사전·장보기·식단·가져오기·커뮤니티·발효 도구·학습·B2B).
 * 기능 ↔ 참고 앱 대응은 docs/FEATURES.md. 다른 회사의 상표·문구·고유 UI는 쓰지 않는다.
 */
import type { Allergen, Diet, Course, RecipeCard, CreatorSummary, ClassCourse, Level, Category, Page, RecipeDetail, Ingredient, Step } from "./types";

// ───────── 재료 사전 (손질·보관·제철·대체·영양·알레르기·다국어 이름) ─────────
export type IngredientGroup = "GRAIN" | "VEGETABLE" | "FRUIT" | "MEAT" | "SEAFOOD" | "DAIRY_EGG" | "SOY_LEGUME" | "NUT_SEED"
  | "SEASONING" | "OIL" | "FERMENT_STARTER" | "LIQUOR_BASE" | "HERB_SPICE" | "OTHER";
export interface Nutrition100g { kcal: number; carbs: number; protein: number; fat: number; sodiumMg: number }
export interface Substitute { name: string; slug?: string; ratio: string; note: string } // ratio 예: "1:1", "버터 100g → 식용유 80g"
export interface IngredientInfo {
  slug: string;
  name: string; // 한국어 표준 이름
  aliases: Record<string, string[]>; // { en: ["tofu"], ja: ["豆腐"], zh: ["豆腐"], fr: [...], ... } — 다국어 재료 인식
  group: IngredientGroup;
  allergens: Allergen[];
  diets: Diet[]; // 이 재료가 어긋나지 않는 식단(예: 두부 → VEGAN, VEGETARIAN, GLUTEN_FREE, DAIRY_FREE, LOW_CARB)
  per100g?: Nutrition100g; // USDA FoodData Central(CC0)·식약처 식품영양성분DB 기준 근사값
  pricePer100gKrw?: number; // 시장 평균가(추정) — 1인분 재료비 계산
  gramsPerUnit?: Record<string, number>; // { "컵": 120, "큰술": 8, "개": 50 } — 가정 계량 → 그램
  seasonMonths: number[]; // 제철 달 1~12
  prep: string[]; // 손질법(쉬운 말, 단계별)
  storage: string[]; // 보관법
  substitutes: Substitute[];
  source: string; // 데이터 출처 표기
}
export interface SolarTerm { name: string; date: string; hanja?: string; description: string; foods: string[]; code?: string } // 24절기(code: 로마자 고정 열쇠, 예: IPCHUN)
export interface SeasonalFeed {
  month: number;
  solarTerms: SolarTerm[]; // 이 달의 절기(보통 2개)
  ingredients: IngredientInfo[];
  recipes: RecipeCard[];
  guides: GuideCard[];
  drinks?: import("./v4").SeasonalDrink[]; // v4 이 달의 절기·명절 음료(술은 성인만)
  monthFoods?: import("./v4").IngredientGuide[]; // 농진청 이달의 식재료(고르는 법·손질·먹는 법)
  monthRecipes?: RecipeCard[]; // 농진청이 이 달에 추천한 레시피
  monthSource?: import("./v4").RecipeGuides["source"];
}
export interface RankingEntry { rank: number; delta: number | null; recipe: RecipeCard } // delta: 지난 기간 대비 순위 변화(null=새로 진입)

/** 검색 확장 파라미터(기존 RecipeQuery에 더해짐) */
export interface RecipeQueryV3 {
  exclude?: string[]; // 빼고 싶은 재료
  diets?: Diet[];
  allergenFree?: Allergen[];
  maxCostKrw?: number; // 1인분 재료비 상한
  course?: Course;
  servings?: number; // 인원(가족 수) — 결과의 재료비를 이 인원 기준으로 다시 계산
  region?: string; // v4 향토 지역
  theme?: import("./types").RecipeTheme; // 테마
  sponsored?: boolean; // v4 false면 협찬 레시피 빼기
  cookingMethod?: import("./v6").CookingMethod; // v6 조리법
  maxKcal?: number; // v6 1인분 열량 상한(공식 열량, 없으면 추정 — 모르는 레시피는 빠짐)
  source?: "PUBLIC" | "CREATOR"; // v6 공개 레시피만 / 크리에이터 레시피만
  stepPhotos?: boolean; // true면 사람이 찍은 단계 사진이 있는 레시피만(AI 그림은 세지 않는다)
}

// ───────── 가이드(기법·손질·민속주 아카이브·안전) ─────────
export type GuideType = "TECHNIQUE" | "INGREDIENT_PREP" | "FOLK_DRINK" | "FERMENT_BASICS" | "SAFETY";
export interface GuideCard { slug: string; type: GuideType; title: string; summary: string; coverUrl?: string; region?: string; minutes: number; tags: string[]; adultOnly?: boolean }
export interface Guide extends GuideCard {
  sections: { heading: string; text: string; imageUrl?: string; videoUrl?: string; tip?: string }[];
  relatedRecipes: RecipeCard[];
  sources: string[];
  updatedAt: string;
  status?: "DRAFT" | "PUBLISHED"; // 마스터 편집용
  relatedRecipeIds?: number[]; // 마스터 응답에만
}
export type GuideInput = Omit<Guide, "relatedRecipes" | "updatedAt"> & { relatedRecipeIds: number[] };

// ───────── 숏폼 ─────────
export interface Short {
  id: string; // "STEP:{recipeId}:{order}" | "COOK:{cookId}"
  kind: "STEP" | "COOK";
  videoUrl: string;
  posterUrl?: string;
  caption: string;
  recipe: RecipeCard;
  author: { id: number; displayName: string; avatarUrl?: string };
  likes: number;
  likedByMe: boolean;
}
export interface ShortsPage { items: (Short | import("./types").AdSlot)[]; nextCursor?: string }

// ───────── 장보기 · 레시피 박스 · 메모 ─────────
export type Aisle = "PRODUCE" | "MEAT_SEAFOOD" | "DAIRY_EGG" | "GRAIN_BAKERY" | "SEASONING" | "FROZEN" | "DRINK_LIQUOR" | "ETC";
export interface ShoppingItem {
  id: number; name: string; amount?: string; grams?: number; aisle: Aisle; checked: boolean;
  recipes: { id: number; title: string }[]; // 이 재료가 필요한 레시피들(같은 재료는 합쳐짐)
  estPriceKrw?: number;
  product?: { id: number; title: string; priceKrw: number }; // 장보기(마켓) 연결
}
export interface ShoppingList { items: ShoppingItem[]; estTotalKrw: number; updatedAt: string }
export interface RecipeCollection { id: number; name: string; emoji?: string; count: number; coverUrls: string[]; updatedAt: string }
export interface RecipeNote { recipeId: number; text: string; updatedAt?: string }

// ───────── 식단(주간 메뉴) ─────────
export type MealSlot = "BREAKFAST" | "LUNCH" | "DINNER" | "SNACK";
export interface MealEntry { id: number; date: string; slot: MealSlot; servings: number; recipe: RecipeCard }
export interface MealPlan {
  weekStart: string; // 월요일 YYYY-MM-DD
  days: { date: string; meals: MealEntry[] }[];
  totals: { costKrw: number; kcalPerDayAvg?: number; recipes: number };
  limits: { suggestDays: number }; // FREE 1일, 구독 7일
}
export interface MealSuggestRequest {
  weekStart: string; days: number; slots: MealSlot[]; people: number;
  maxMinutes?: number; budgetPerMealKrw?: number; diets?: Diet[]; allergenFree?: Allergen[];
  usePantry: boolean; replace: boolean;
  style?: "KOREAN_SET" | "ONE_DISH" | "MIXED"; // KOREAN_SET: 밥 + 국 + 반찬 조합
}

// ───────── 내 레시피(가져오기: 링크·글·사진) ─────────
export interface RecipeDraft {
  title: string; summary?: string; servings?: number; minutes?: number; category?: Category; country?: string; course?: Course;
  ingredients: Ingredient[]; steps: Pick<Step, "order" | "text" | "timerSeconds">[];
  coverUrl?: string; sourceUrl?: string;
}
export interface ImportResult { draft: RecipeDraft; source: "URL" | "TEXT" | "IMAGE"; engine: "STRUCTURED_DATA" | "RULES" | "AI"; warnings: string[]; /** 이름 · 재료 · 순서 어디에도 넣지 못한 줄 */ leftover?: string[] }
export interface ImportRequest { url?: string; text?: string; imageUploadId?: string }

// ───────── 사진 · 영상 · 영상 링크로 레시피 추출(AI · 작업으로 돌고 진행 상황을 묻는다) ─────────
/** 근거(믿을 만한 순): 영상 속 말 · 사진/자막/연결된 레시피 글 · 영상 설명란 · 화면에 보임 · 추정 */
export type ExtractEvidence = "SPOKEN" | "TEXT" | "DESCRIPTION" | "SEEN" | "ESTIMATED";
export type ExtractSource = "PHOTO" | "VIDEO" | "LINK";
export type ExtractKind = "DISH" | "WRITTEN" | "PACKAGE" | "INGREDIENTS" | "VIDEO" | "LINK";
export type ExtractPhotoMode = "AUTO" | "DISH" | "WRITTEN";
export interface ExtractCandidate { name: string; confidence: number; reason: string }
/** draft.ingredients 와 같은 순서 · 같은 개수 */
export interface ExtractIngredientMeta { name: string; evidence: ExtractEvidence; atSecond?: number; matchedSlug?: string; matchedName?: string }
/** draft.steps 와 같은 순서 · 같은 개수 */
export type ExtractHeat = "LOW" | "MEDIUM_LOW" | "MEDIUM" | "MEDIUM_HIGH" | "HIGH";
/** draft.steps 와 같은 순서 · 같은 개수. heat: 불 세기 · cue: 다 됐는지 보는 기준(정밀 정리 때) */
export interface ExtractStepMeta { order: number; evidence: ExtractEvidence; startSecond?: number; heat?: ExtractHeat; cue?: string }
/** 조리 방식 분석(솥담에 없는 요리 · 정밀 정리 때) */
export interface ExtractMethod { style: string; techniques: string[]; heatProfile: string; keyPoints: string[]; equipment: string[] }
export interface ExtractResult {
  draft: RecipeDraft; source: ExtractSource; kind: ExtractKind;
  confidence: number; // 0~100
  candidates: ExtractCandidate[];
  ingredientMeta: ExtractIngredientMeta[]; stepMeta: ExtractStepMeta[];
  observations: string[]; tips: string[];
  similar: { id: number; slug: string; title: string }[];
  warnings: string[];
  video?: { durationSeconds: number; frames: number; transcribed: boolean };
  link?: { platform: "YOUTUBE" | "TIKTOK" | "INSTAGRAM"; url: string; description: boolean; linkedRecipeUrl?: string; thumbnail: boolean };
  canRetryWithHint: boolean; // 사진: 요리 이름을 고쳐 다시(1시간 안에는 횟수를 세지 않음)
  counted: boolean; remaining: number;
  novel: boolean; // 솥담에 같은 요리가 없어 재료 · 조리 방식을 한 번 더 정밀하게 정리함
  method?: ExtractMethod;
  nutrition?: ExtractNutrition | null;
}
/**
 * 영양 추정: 솥담 재료 사전의 100g 당 영양 × 추정 분량(AI 가 지어낸 숫자가 아님).
 * coverage: 계산에 들어간 재료 비율(0~100) · unmatched: 사전에 없어 빠진 재료 · allergens: 이어진 재료에서 찾은 것만
 */
export interface ExtractNutrition {
  perServing?: Nutrition100g | null; total: Nutrition100g; coverage: number; unmatched: string[]; allergens: Allergen[]; source: string;
}
export interface ExtractJob {
  id: string; source: ExtractSource; status: "QUEUED" | "RUNNING" | "DONE" | "FAILED";
  stage: string; progress: number; result?: ExtractResult; errorCode?: string; errorMessage?: string;
}
export interface ExtractPhotosRequest { uploadIds: string[]; dishHint?: string; mode?: ExtractPhotoMode }

// ───────── AI 도우미(키 없으면 규칙 기반으로 동작) ─────────
export interface AiPantryRecipeRequest { ingredients?: string[]; maxMinutes?: number; servings?: number; diets?: Diet[] }
export interface AiPantryRecipeResult { matches: RecipeCard[]; idea?: RecipeDraft & { missing: string[] }; engine: "AI" | "RULES"; remaining: number }
export interface AiFermentHelpRequest { batchId?: number; symptom: string; photoUploadId?: string }
export interface AiFermentHelpResult {
  severity: "OK" | "WATCH" | "DISCARD"; // 정상 · 지켜보기 · 버리기
  answer: string; checks: string[]; engine: "AI" | "RULES"; remaining: number;
  disclaimer: string; // "사진·설명만으로는 확실하지 않아요. 곰팡이가 의심되면 버리세요"
}
export interface AiSubstituteResult { ingredient: string; options: Substitute[]; engine: "AI" | "RULES" }
export interface AiUsage {
  plan: string; pantryRecipe: { used: number; limit: number }; fermentHelp: { used: number; limit: number };
  import: { used: number; limit: number }; // 사진 · 영상 링크(월)
  importVideo?: { used: number; limit: number }; // 영상 파일(월)
  speechReady?: boolean; // AI 없이도 영상 속 말을 받아 적어 규칙으로 나눌 수 있음
  aiReady?: boolean; // false 면 AI 없이 동작(사진 · 영상은 적은 요리 이름으로 솥담 레시피 초안)
}

// ───────── 커뮤니티(조리 인증·Q&A·전문가 상담·팔로우·신고) ─────────
export interface PublicUser { id: number; displayName: string; avatarUrl?: string; badge?: "EXPERT" | "CREATOR" | "STAFF" }
export interface PublicCook {
  id: number; user: PublicUser; rating?: number; comment?: string; photoUrl?: string; videoUrl?: string; createdAt: string;
  likes: number; likedByMe: boolean;
  creatorReply?: { text: string; at: string };
  mine?: boolean; // 내가 쓴 후기(고치기 · 지우기)
}
/** 이용후기 목록 + 레시피 별점 요약 + 내가 쓴 후기(어느 쪽에 있든) */
export interface ReviewPage { items: PublicCook[]; page: number; size: number; total: number; rating: number; ratingCount: number; mine?: PublicCook }
export interface ReviewInput { rating?: number; comment?: string; photoUploadId?: string; videoUploadId?: string; public?: boolean; removeMedia?: boolean }
export type Board = "COOKING" | "BAKING" | "FERMENT" | "GENERAL";
export interface Thread {
  id: number; board: Board; title: string; body: string; author: PublicUser; createdAt: string;
  answerCount: number; acceptedAnswerId?: number; expertRequested: boolean;
  recipe?: { id: number; slug: string; title: string }; photoUrls: string[];
  status: "OPEN" | "ANSWERED" | "CLOSED";
}
export interface Answer { id: number; author: PublicUser; body: string; createdAt: string; accepted: boolean; helpful: number; helpfulByMe: boolean }
export interface ThreadDetail { thread: Thread; answers: Answer[]; canAccept: boolean }
export type ReportTarget = "RECIPE" | "COOK" | "THREAD" | "ANSWER" | "USER" | "JOB";
export interface Report {
  id: number; targetType: ReportTarget; targetId: number; reason: string; reporter: PublicUser; createdAt: string;
  status: "OPEN" | "DISMISSED" | "ACTIONED"; preview: string; note?: string;
}
export interface CreatorPage {
  creator: CreatorSummary; bio: string; followers: number; following: boolean; recipeCount: number;
  recipes: RecipeCard[]; classes: ClassCourse[]; guidesAnswered: number;
}

// ───────── 클래스 학습(진도·과제 채점·수료증) ─────────
export interface Submission {
  id: number; classId: number; classTitle: string; lessonId: number; lessonTitle: string; assignment: string;
  student: PublicUser; photoUrl: string; note?: string; createdAt: string;
  status: "PENDING" | "PASSED" | "RETRY"; score?: number; feedback?: string; gradedAt?: string;
}
export interface Certificate {
  code: string; userName: string; classTitle: string; creatorName: string; issuedAt: string; lessons: number; minutes: number;
  verifyUrl: string; notice: string; // "솥담 수료 확인서이며 국가·민간 공인 자격이 아니에요"
}

// ───────── 채용(사업자) ─────────
export type JobRole = "COOK" | "PREP" | "PASTRY" | "BAKER" | "BREWER" | "SOMMELIER" | "HALL" | "INSTRUCTOR" | "OTHER";
export type Employment = "FULL_TIME" | "PART_TIME" | "CONTRACT" | "INTERN";
export interface Job {
  id: number; studio: { id: number; name: string; handle: string; avatarUrl?: string };
  title: string; role: JobRole; employment: Employment; region: string; salaryText: string;
  description: string; requirements: string[]; benefits: string[];
  status: "DRAFT" | "OPEN" | "CLOSED" | "EXPIRED"; featured: boolean;
  createdAt: string; openedAt?: string; closesAt?: string;
  applicationCount?: number; // 공고 주인만
  appliedByMe?: boolean;
}
export type JobInput = Pick<Job, "title" | "role" | "employment" | "region" | "salaryText" | "description" | "requirements" | "benefits">;
export interface JobApplication {
  id: number; job: Pick<Job, "id" | "title" | "studio">; applicant: PublicUser;
  message: string; portfolioUrl?: string; certificates: Certificate[];
  status: "SUBMITTED" | "REVIEWING" | "INTERVIEW" | "REJECTED" | "HIRED"; createdAt: string;
}
export interface HiringStatus { planActiveUntil?: string; openJobs: number; singlePostPriceKrw: number; planMonthlyKrw: number }

// ───────── 팀 이용권(사업자 직원 교육) ─────────
export interface Team {
  seats: number; used: number; expiresAt?: string; pricePerSeatMonthlyKrw: number;
  members: { id: number; email: string; userId?: number; displayName?: string; status: "INVITED" | "ACTIVE"; joinedAt?: string;
    completedLessons: number; certificates: number; lastActiveAt?: string }[];
}

// ───────── 데이터 API(사업자) ─────────
export interface ApiKeyInfo { id: number; name: string; prefix: string; createdAt: string; lastUsedAt?: string; key?: string } // key는 만들 때 한 번만
export interface ApiUsage {
  plan: "FREE" | "PRO"; planActiveUntil?: string; month: string; calls: number; limit: number;
  byDay: { date: string; calls: number }[]; proMonthlyKrw: number;
}
export interface NutritionAnalysis {
  totals: Nutrition100g; perServing?: Nutrition100g; allergens: Allergen[]; diets: Diet[];
  lines: { input: string; matched?: string; grams: number; kcal: number }[]; unmatched: string[]; source: string;
}

// ───────── 브랜드 성과(리테일 미디어) ─────────
export interface CampaignReport {
  campaignId: number; name: string;
  totals: { impressions: number; clicks: number; saves: number; cooks: number; orders: number; orderRevenueKrw: number; spentKrw: number };
  rates: { ctr: number; cookRate: number; purchaseRate: number; roas: number | null };
  daily: { date: string; impressions: number; clicks: number; cooks: number; orders: number; orderRevenueKrw: number }[];
  attributionWindowDays: number; // 클릭 후 N일 안 같은 사용자의 해당 상품 구매를 성과로 셈
}

// ───────── 마켓 가격 비교 ─────────
export interface PriceCompare { ingredient: IngredientInfo | null; products: (import("./types").Product & { unitPricePer100gKrw?: number })[] }

// ───────── 가공식품(시판 제품) — Open Food Facts(ODbL 1.0). 화면에 출처·라이선스를 꼭 보여 준다 ─────────
export interface FoodProduct {
  barcode: string; name: string; nameEn?: string; brand?: string; quantity?: string; netGrams?: number; categories: string[];
  ingredientsText?: string; allergens: Allergen[]; traces: Allergen[]; allergenTags: string[];
  per100g?: { kcal?: number; carbs?: number; sugars?: number; protein?: number; fat?: number; saturatedFat?: number; fiber?: number; sodiumMg?: number };
  nutriscore?: "a" | "b" | "c" | "d" | "e"; nova?: 1 | 2 | 3 | 4; ingredientSlug?: string; sourceUrl: string; sourceModified?: string;
}
export interface FoodProductPage { items: FoodProduct[]; total: number; attribution: string; license: string; sourceUrl: string }

// ───────── 사진 출처(시드 사진의 자유 라이선스 표기) ─────────
export interface ImageCredit {
  kind: "RECIPE" | "CLASS" | "GUIDE" | "PRODUCT"; // v5 PRODUCT: 마켓 시드 상품
  /** 레시피·가이드는 slug, 클래스는 제목 */
  key: string;
  imageUrl: string;
  title: string;
  author: string;
  license: string;
  licenseUrl: string | null;
  sourceUrl: string;
  note: string | null;
}

export type { Level, Page, RecipeDetail };

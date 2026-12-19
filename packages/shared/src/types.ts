import type { SolarTerm, RankingEntry } from "./v3";
/**
 * SOTDAM(솥담) 공용 타입 — API 계약(docs/API.md)과 1:1로 맞춘다.
 * 금액은 모두 "최소 화폐 단위 정수"(KRW는 원)로 주고받는다. 부동소수 금액 금지.
 */

// ───────── 공통 ─────────
export type Currency = "KRW";
export type Money = { amount: number; currency: Currency };
export type Page<T> = { items: T[]; page: number; size: number; total: number };
export type ApiError = { code: string; message: string; fields?: Record<string, string> };

export type Role = "USER" | "CREATOR" | "BUSINESS" | "ADMIN" | "SUPER_MASTER";
export type Locale = "ko" | "ja" | "en";

// ───────── 회원 ─────────
export interface User {
  id: number;
  email: string;
  displayName: string;
  roles: Role[];
  adultVerified: boolean;
  plan: PlanCode; // 현재 이용 중인 구독(없으면 FREE)
  avoidIngredients: string[];
  unit: "HOUSEHOLD" | "METRIC"; // 컵·숟가락 / g·ml
  createdAt: string;
}
export interface AuthResponse { accessToken: string; user: User }

// ───────── 레시피 ─────────
export type Category = "COOKING" | "BAKING" | "FERMENTATION";
export type Level = "EASY" | "MEDIUM" | "CHALLENGE"; // 쉬움 · 보통 · 도전
export type Access = "FREE" | "PREMIUM" | "PAID"; // 무료 · 구독 · 단품 구매
export type RecipeStatus = "DRAFT" | "REVIEW" | "PUBLISHED" | "REJECTED" | "HIDDEN" | "PRIVATE"; // PRIVATE: 내가 가져온 개인 레시피(공개 안 됨)
/** 식약처 알레르기 표시 대상 기준 */
export type Allergen = "EGG" | "MILK" | "BUCKWHEAT" | "PEANUT" | "SOY" | "WHEAT" | "MACKEREL" | "CRAB" | "SHRIMP" | "PORK" | "PEACH"
  | "TOMATO" | "SULFITE" | "WALNUT" | "CHICKEN" | "BEEF" | "SQUID" | "SHELLFISH" | "PINE_NUT";
export type Diet = "VEGAN" | "VEGETARIAN" | "PESCATARIAN" | "GLUTEN_FREE" | "DAIRY_FREE" | "LOW_CARB";
/** 식단 조합 역할: 밥(주식) + 국 + 반찬 */
export type Course = "RICE" | "NOODLE" | "MAIN" | "SIDE" | "SOUP" | "SALAD" | "BREAD" | "DESSERT" | "DRINK" | "SAUCE" | "PRESERVE";
export type SafetyTag = "KNIFE" | "FIRE" | "HOT" | "RAW_MEAT" | "ALCOHOL";

export interface Ingredient {
  name: string;
  household: string; // "1컵"
  grams?: number; // 자세히 보기용
  note?: string;
  sponsoredProductId?: number; // 브랜드 솔루션: 재료 슬롯 추천 제품
  ingredientSlug?: string; // v3: 재료 사전 연결(손질법·대체 재료·영양)
  role?: "MAIN" | "SUB" | "SEASONING" | "GARNISH" | "OPTIONAL"; // v5: 재료 무게(비면 서버가 추정)
}
export interface Step {
  order: number;
  text: string; // 한 문장, 초등 3학년 수준
  needs: string[]; // 이 단계에 필요한 것
  timerSeconds?: number;
  timerLabel?: string; // 이름 붙은 타이머
  safety: SafetyTag[];
  loopVideoUrl?: string; // 5~10초 반복 영상
  imageUrl?: string; // 단계 사진(업로드 URL)
}
export interface CreatorSummary {
  id: number;
  displayName: string;
  handle: string;
  avatarUrl?: string;
  verified: boolean;
  kind: "INDIVIDUAL" | "BUSINESS" | "SYSTEM"; // v6 SYSTEM: 시스템 계정 "솥담 공개 레시피"
}
export interface RecipeCard {
  id: number;
  slug: string;
  title: string;
  country: string; // ISO 3166-1 alpha-2
  category: Category;
  level: Level;
  minutes: number;
  coverUrl: string;
  access: Access;
  priceKrw?: number; // access=PAID 일 때
  verified: boolean; // 전문가 검수
  adultOnly: boolean; // 술 빚기·담금주
  rating: number; // 0~5
  creator: CreatorSummary;
  haveCount?: number; // "8개 중 6개 있어요"
  totalIngredients: number;
  status?: RecipeStatus; // 스튜디오·검수 화면용
  // v3: 재료 사전에서 서버가 자동 계산(크리에이터가 따로 입력하지 않음)
  costPerServingKrw?: number; // 1인분 예상 재료비(시장 평균가 기준 추정)
  allergens?: Allergen[]; // 알레르기 유발 재료(식약처 표시 대상 기준)
  diets?: Diet[]; // 채식·비건·저탄수 등
  course?: Course; // 밥·국·반찬 조합 식단용
  cookPhotoCount?: number; // 공개 조리 인증 수
  // v4
  region?: string; // 향토 지역(예: "전라도", "Provence") — 나라 안 지역 필터
  sponsor?: import("./v4").SponsorLabel; // 브랜드 협찬 레시피면 '광고' 표시
  flavors?: import("./v4").FlavorTag[]; // 재료로 자동 판정(페어링용)
  // v6 공개 레시피
  source?: import("./v6").RecipeSource; // 공개 레시피 출처(크리에이터 레시피는 없음)
  officialKcal?: number; // 식약처 공식 1인분 열량('공식' 표시). 그 밖의 영양은 추정
  cookingMethod?: import("./v6").CookingMethod;
  themes?: RecipeTheme[]; // 테마(향토요리·정밀 레시피·명절 음식…)
}
/** 레시피 테마 — 나라·지역과 따로 성격으로 묶어 보기 */
export type RecipeTheme = "LOCAL" | "FESTIVE" | "ONE_BOWL" | "KIMCHI" | "PRESERVE" | "PRECISION" | "SCHOOL" | "HEALTHY";
export interface ThemeCount { theme: RecipeTheme; count: number }
export interface RecipeDetail extends RecipeCard {
  summary: string;
  servings: number;
  ingredients: Ingredient[];
  steps: Step[]; // 잠긴 레시피는 앞 2단계만 내려옴
  locked: boolean;
  advanced?: Record<string, string>; // 자세히 보기(베이커스 %, OG/FG 등)
  nutrition?: { kcal: number; carbs: number; protein: number; fat: number; sodiumMg: number; source: string };
  sources: string[]; // 데이터 출처·라이선스 표기
  createdAt: string;
  rejectReason?: string;
  course?: Course;
  nutritionAuto?: boolean; // v3: 재료 그램으로 자동 계산한 영양(추정)
  perServing?: { kcal: number; carbs: number; protein: number; fat: number; sodiumMg: number }; // 1인분
  ownerOnly?: boolean; // PRIVATE 레시피(가져온 레시피)
  sourceUrl?: string; // 가져온 레시피의 원문 링크
  // v6
  original?: import("./v6").RecipeOriginal; // 번역 레시피에만('원문 보기'), 잠긴 레시피에는 없음
  tips?: string[]; // 요리 팁
  minutesEstimated?: boolean; // 조리 시간이 원본에 없어 추정한 값
}
export type EngagementType = "QUALIFIED_VIEW" | "SAVE" | "COOK_START" | "COOK_COMPLETE" | "RATE";

export interface HomeFeed {
  greeting: string;
  continueCooking?: { recipe: RecipeCard; stepDone: number; stepTotal: number };
  continueBatch?: FermentBatch;
  tiles: { key: Category; title: string; subtitle: string }[];
  recommended: (RecipeCard | AdSlot)[]; // 최대 6장, 광고는 6장당 1개 이하
  seasonal?: { month: number; solarTerm?: SolarTerm; ingredients: { slug: string; name: string }[]; recipes: RecipeCard[] }; // v3 제철
  ranking?: RankingEntry[]; // v3 이번 주 인기(상위 5)
  following?: RecipeCard[]; // v3 팔로우한 크리에이터의 새 레시피
}

// ───────── 발효 기록 ─────────
export interface FermentBatch {
  id: number;
  name: string;
  recipeId?: number;
  startedAt: string;
  day: number; // N일째
  nextAction?: { at: string; text: string; code?: string | null }; // code: 서버가 만든 문장이면 고정 열쇠(FEED)
  timeline: { at: string; text: string; done: boolean }[];
  logs: { at: string; tempC?: number; gravity?: number; ph?: number; note?: string; photoUrl?: string; kind?: "LOG" | "FEED" }[];
  status: "ACTIVE" | "DONE";
  // v3
  kind: BatchKind;
  og?: number; // 처음 비중
  targetFg?: number;
  stats?: BatchStats;
  feedEveryHours?: number; // 사워도우 스타터 먹이 주기
  nextFeedAt?: string;
  style?: string; // v4 스타일 가이드 코드(FermentStyle.code)
  styleCheck?: { og?: "IN" | "LOW" | "HIGH"; fg?: "IN" | "LOW" | "HIGH"; abv?: "IN" | "LOW" | "HIGH" }; // v4 스타일 범위 비교
  deviceConnected?: boolean; // v4 측정 기기 토큰 있음
  rating?: number; // 끝낼 때 별점
  finishNote?: string;
}
export type BatchKind = "MAKGEOLLI" | "YAKJU" | "WINE" | "MEAD" | "CIDER" | "BEER" | "KOMBUCHA" | "KIMCHI" | "JANG" | "SOURDOUGH_STARTER" | "BREAD" | "OTHER";
export interface BatchStats {
  abvEstimate?: number; // OG와 마지막 비중으로 추정
  attenuationPct?: number; // 겉보기 발효도
  sugarBreakReached?: boolean; // 당 1/3 분해 지점(영양제 마지막 투입 시점)
  trend: "NO_DATA" | "ACTIVE" | "SLOWING" | "STALLED" | "STABLE"; // 최근 기록으로 본 발효 흐름
  trendText: string; // 쉬운 말 한 줄
  lastTempC?: number;
  tempWarning?: string; // 권장 온도 범위를 벗어났을 때
  trendCode?: "NO_DATA_NONE" | "NO_DATA_ONE" | "ACTIVE" | "SLOWING" | "STALLED" | "STABLE" | string; // trendText의 열쇠
  pointsPerDay?: number | null; // ACTIVE일 때 하루 비중 감소 폭(포인트)
  tempWarningCode?: "TOO_COLD" | "TOO_HOT" | string | null; // tempWarning의 열쇠
  tempMin?: number | null; // 권장 온도 범위
  tempMax?: number | null;
}

// ───────── 구독·결제 ─────────
export type PlanCode = "FREE" | "PLUS" | "FAMILY" | "MASTER";
export type BillingPeriod = "MONTHLY" | "YEARLY";
export type Channel = "APPLE" | "GOOGLE" | "WEB_PG";
export interface Plan {
  code: PlanCode;
  name: string;
  monthlyKrw: number;
  yearlyKrw: number;
  trialDays: number;
  seats: number;
  features: string[];
  limits: { aiPantryPerMonth: number; activeBatches: number; ads: boolean; offline: boolean; classesIncluded: boolean };
}
export interface Subscription {
  plan: PlanCode;
  period?: BillingPeriod;
  channel?: Channel;
  status: "NONE" | "TRIAL" | "ACTIVE" | "PAUSED" | "GRACE" | "CANCELED" | "EXPIRED";
  currentPeriodEnd?: string;
  willRenew: boolean;
}

// ───────── 단품 · 클래스 · 체험 · 커머스 ─────────
export type PurchaseKind = "RECIPE" | "CLASS" | "TIP" | "SUBSCRIPTION" | "ORDER" | "BOOKING" | "PARTNER_PRO" | "DATA_API"
  | "JOB_POST" | "HIRING_PLAN" | "TEAM_SEATS" | "API_PLAN"
  | "LIVE" | "SPONSORSHIP"; // v4
export interface ClassCourse {
  id: number; title: string; coverUrl: string; creator: CreatorSummary;
  lessons: number; minutes: number; priceKrw: number; level: Level; includedInMaster: boolean; summary: string;
}
export interface Experience {
  id: number; title: string; coverUrl: string; host: CreatorSummary; region: string;
  priceKrw: number; minutes: number; adultOnly: boolean; summary: string;
  slots: { id: number; startsAt: string; remaining: number }[];
}
export type ProductCategory = "FOOD" | "MEALKIT" | "KITCHENWARE" | "APPLIANCE" | "TRADITIONAL_LIQUOR";
export interface Product {
  id: number; title: string; imageUrl: string; priceKrw: number; category: ProductCategory;
  seller: CreatorSummary; adultOnly: boolean; stock: number;
  // v3 브랜드 정보 도구(판매자가 입력하는 영양·알레르기·원재료)
  netGrams?: number; // 내용량(g) — 100g당 가격 비교용
  unitPricePer100gKrw?: number;
  ingredientSlug?: string; // 재료 사전 연결(가격 비교)
  nutrition?: { kcal: number; carbs: number; protein: number; fat: number; sodiumMg: number; per: string };
  allergens?: Allergen[];
  ingredientsText?: string; // 원재료명
  // v4
  barcode?: string; // 판매자가 입력한 상품 바코드(EAN-13 등, 마켓 상품 안에서만 찾음)
  reviewStatus?: import("./v4").ProductReviewStatus; // 입점 심사(새 상품은 PENDING_REVIEW → 마스터 승인 뒤 공개)
  rating?: number; reviewCount?: number; // 상품 리뷰(체험단 포함)
  tools?: string[]; // 주방용품이면 어떤 도구인지(예: "무쇠팬") — 레시피 도구 연결
}
export interface OrderRequest { items: { productId: number; qty: number }[]; attributionRecipeId?: number; channel: "WEB_PG" }

/** 클래스 강의. 잠긴 강의는 play 호출 시 403(PLAN_REQUIRED). */
export interface ClassLesson {
  id: number; order: number; title: string; minutes: number; preview: boolean; locked: boolean; hasVideo: boolean;
  assignment?: string; // v3 과제(사진 제출 → 크리에이터 채점)
  completed?: boolean; // v3 내가 끝까지 본 강의
  submission?: { id: number; status: "PENDING" | "PASSED" | "RETRY"; score?: number; feedback?: string };
}
export interface ClassLessons {
  access: "OWNED" | "MASTER" | "CREATOR" | "TEAM" | "NONE"; // TEAM: 회사 팀 이용권
  lessons: ClassLesson[];
  progress?: { completed: number; total: number; percent: number; certificateCode?: string };
}
export interface LessonPlayback { url: string; expiresAt: string; kind: "MP4" | "HLS" | "EXTERNAL" }

export interface MyOrder { id: number; createdAt: string; seller: string; items: string; amountKrw: number; status: "PAID" | "CANCELED"; paymentOrderNo?: string }
export interface MyBooking { id: number; experienceId: number; experience: string; startsAt: string; people: number; amountKrw: number; status: "CONFIRMED" | "CANCELED"; paymentOrderNo?: string }

// ───────── 웹 결제(PG · 토스페이먼츠) ─────────
/**
 * 웹 결제는 모두 '결제 의도(PaymentIntent)'를 먼저 만들고 → 결제창 → 서버 승인(confirm)으로 확정한다.
 * 앱은 디지털 상품(구독·레시피·클래스·응원)을 인앱결제로만 사고, 실물 상품(ORDER)·체험(BOOKING)만 이 흐름을 쓴다(returnTo: "app").
 */
export type CheckoutKind = "SUBSCRIPTION" | "RECIPE" | "CLASS" | "TIP" | "ORDER" | "BOOKING" | "PARTNER_PRO"
  | "JOB_POST" | "HIRING_PLAN" | "TEAM_SEATS" | "API_PLAN" // v3 사업자(B2B) 상품 — 웹 결제 전용
  | "LIVE" | "SPONSORSHIP"; // v4: 라이브 강좌(앱은 인앱결제 상품 없음 → 웹 결제), 브랜드 협찬비(웹 결제 전용)
export type CheckoutRequest = { returnTo?: "web" | "app" } & (
  | { kind: "SUBSCRIPTION"; plan: Exclude<PlanCode, "FREE">; period: BillingPeriod }
  | { kind: "RECIPE" | "CLASS"; targetId: number }
  | { kind: "TIP"; targetId: number; amountKrw: number }
  | { kind: "ORDER"; items: { productId: number; qty: number }[]; attributionRecipeId?: number; couponIds?: number[] } // v4 couponIds: 받은 판촉 쿠폰
  | { kind: "BOOKING"; experienceId: number; slotId: number; people: number }
  | { kind: "PARTNER_PRO" }
  | { kind: "JOB_POST"; jobId: number } // 공고 1건 30일 게시
  | { kind: "HIRING_PLAN" } // 채용 이용권 1개월(공고 무제한 + 상단 노출)
  | { kind: "TEAM_SEATS"; seats: number; months: 1 | 3 | 6 | 12 } // 팀 이용권(직원 교육)
  | { kind: "API_PLAN"; plan: "PRO" } // 데이터 API 프로 1개월
  | { kind: "LIVE"; liveId: number } // v4 라이브 강좌 1회
  | { kind: "SPONSORSHIP"; applicationId: number } // v4 협찬 지원 수락 = 협찬비 결제
);
export interface PaymentIntent {
  orderNo: string; // 토스 orderId로 그대로 쓴다
  kind: CheckoutKind;
  orderName: string;
  amountKrw: number;
  status: "READY" | "DONE" | "FAILED" | "CANCELED" | "EXPIRED";
  /** INSTANT=개발용 즉시 승인(결제창 없음) · PAYMENT=일반 결제창 · BILLING=자동결제 카드 등록(웹 구독) */
  mode: "INSTANT" | "PAYMENT" | "BILLING";
  /** DEV=키 없는 개발 모드(웹 결제 페이지에 '테스트 결제' 버튼) · TOSS=토스페이먼츠 결제위젯/SDK */
  provider: "DEV" | "TOSS";
  clientKey?: string; // TOSS일 때만
  customerKey: string;
  checkoutUrl: string; // {웹}/checkout/{orderNo}?t=…(&r=app) — 앱은 인앱 브라우저로 연다
  checkoutToken: string; // 로그인 없이 결제 페이지에서 쓰는 30분짜리 토큰(t)
  successUrl: string; // 토스가 paymentKey·orderId·amount(또는 authKey·customerKey)를 붙여 돌려보냄
  failUrl: string; // 토스가 code·message·orderId를 붙여 돌려보냄
  appReturnUrl?: string; // returnTo=app: 결과 페이지가 마지막에 여는 sotdam://checkout-result?orderNo=…&status=…
  resultId?: number; // DONE: purchaseId / orderId / bookingId
  expiresAt: string;
  failReason?: string;
  createdAt: string;
}
export interface ConfirmPaymentRequest { orderNo: string; paymentKey: string; amount: number; t?: string }
export interface ConfirmBillingRequest { orderNo: string; authKey: string; customerKey: string; t?: string }

/** 앱스토어 상품(가격 단계). 단품 레시피·클래스 가격은 이 단계 중 하나여야 앱에서 팔 수 있다. */
export interface StoreProducts {
  subscriptions: { plan: Exclude<PlanCode, "FREE">; period: BillingPeriod; productId: string }[];
  priceTiers: number[]; // 예: 4900 → sotdam_recipe_4900 / sotdam_class_4900
  tipTiers: number[]; // sotdam_tip_{금액}
}
/** 앱 단품 구매 확정: 스토어 결제 후 서버가 RevenueCat으로 거래를 확인한다. 409 PENDING_VERIFICATION이면 잠시 뒤 다시 보낸다. */
export interface StorePurchaseRequest {
  kind: "RECIPE" | "CLASS" | "TIP";
  targetId: number;
  amountKrw?: number;
  channel: "APPLE" | "GOOGLE";
  productId: string; // sotdam_{recipe|class|tip}_{KRW}
  storeTransactionId: string;
}

// ───────── 알림 · 업로드 · 요리 기록 ─────────
/** locale: 기기의 화면 언어(getLocale()) — 한국어가 아니면 서버가 푸시를 그 말의 짧은 안내로 보낸다 */
export interface DeviceRegistration { token: string; platform: "IOS" | "ANDROID" | "WEB"; provider: "EXPO"; locale?: string }
export type NotificationType =
  | "RECIPE_APPROVED" | "RECIPE_REJECTED" | "STATEMENT_READY" | "PAYOUT_PAID"
  | "ORDER_PAID" | "BOOKING_CONFIRMED" | "PAYMENT_CANCELED" | "SUBSCRIPTION_RENEWED" | "SUBSCRIPTION_RENEWAL_FAILED"
  | "CAMPAIGN_APPROVED" | "CAMPAIGN_REJECTED" | "NEW_ORDER" | "NEW_BOOKING"
  // v3
  | "BATCH_STEP" | "STARTER_FEED" | "NEW_ANSWER" | "ANSWER_ACCEPTED" | "EXPERT_QUESTION" | "COOK_REPLY" | "COOK_LIKED"
  | "NEW_FOLLOWER" | "NEW_RECIPE" | "ASSIGNMENT_SUBMITTED" | "ASSIGNMENT_GRADED" | "CERTIFICATE_ISSUED"
  | "JOB_APPLICATION" | "APPLICATION_STATUS" | "TEAM_INVITE" | "REPORT_RESOLVED" | "MEAL_PLAN_READY"
  // v4
  | "LIVE_STARTING" | "LIVE_CANCELED" | "LIVE_REPLAY" | "COUPON_EXPIRING" | "SPONSOR_APPLICATION" | "SPONSOR_STATUS"
  | "TESTER_APPLICATION" | "TESTER_SELECTED" | "PRODUCT_REVIEWED" | "MAGAZINE_ISSUE" | "INVENTORY_LOW" | "INVENTORY_EXPIRING" | "BREW_RECIPE_CLONED";
/**
 * title·body: 서버가 한국어로 채운 문장. titleKey·bodyKey(+params): 한국어 원문 틀과 값 — 있으면 t(틀, 값)으로 화면 언어에 맞춰
 * 보여 준다(notificationText). 옛 알림·자유 문장은 없음(null).
 */
export interface AppNotification {
  id: number; type: NotificationType; title: string; body: string; link?: string; read: boolean; createdAt: string;
  titleKey?: string | null; titleParams?: Record<string, string> | null; bodyKey?: string | null; bodyParams?: Record<string, string> | null;
}

export type UploadPurpose = "RECIPE_COVER" | "RECIPE_STEP" | "COOK_PHOTO" | "AVATAR" | "PRODUCT" | "EXPERIENCE" | "CLASS_COVER" | "CAMPAIGN" | "LESSON_VIDEO"
  | "COOK_VIDEO" | "COMMUNITY" | "BATCH_PHOTO" | "ASSIGNMENT" | "IMPORT_IMAGE" | "GUIDE" // v3
  | "LIVE_COVER" | "MAGAZINE" | "TESTER_REVIEW" | "TASTING" // v4 (TASTING은 비공개 서명 URL)
  | "PRODUCT_REVIEW"; // v4 구매자 상품 리뷰 사진(공개)
/** 이미지 10MB(jpeg·png·webp·heic), 강의 영상 500MB(mp4). url은 바로 <img src>에 쓴다(COOK_PHOTO·LESSON_VIDEO는 서명된 URL). */
export interface Upload { id: string; url: string; purpose: UploadPurpose; contentType: string; bytes: number }

export interface CookLog {
  id: number; recipe: RecipeCard; cookedAt: string; rating?: number; note?: string; photoUrl?: string;
  public?: boolean; comment?: string; videoUrl?: string; // v3: 공개 조리 인증(후기)
}

// ───────── 광고(브랜드 솔루션) ─────────
export type Placement = "FEED" | "RECIPE_INGREDIENT" | "SEARCH_TOP" | "SHORTS"; // SHORTS: 숏폼 8개당 1개(FREE만)
/** v4 문맥 타기팅: 캠페인에 붙이면 그 재료·나라·지역의 레시피 화면에서 우선 노출(비면 전체) */
export interface AdTargeting { ingredientSlugs?: string[]; countries?: string[]; regions?: string[] }
export type BillingModel = "CPM" | "CPC" | "CPCOOK" | "FLAT";
export interface AdSlot {
  kind: "AD";
  impressionId: string;
  campaignId: number;
  advertiser: string;
  title: string;
  imageUrl: string;
  landingRecipeId?: number;
  landingProductId?: number;
  label: "광고";
}

// ───────── 크리에이터·사업자 스튜디오 ─────────
export interface StudioDashboard {
  month: string; // YYYY-MM
  estimatedEarnings: Money;
  byStream: { stream: RevenueStream; amount: number }[];
  followers: number;
  cookCompletes: number;
  qualifiedViews: number;
  saves: number;
  topRecipes: { recipe: RecipeCard; points: number; earnings: number }[];
  pendingReview: number;
  nextPayout?: { date: string; amount: number };
}
export type RevenueStream =
  | "SUB_POOL" // 구독 크리에이터 풀(사용자 중심 배분)
  | "CLASS_POOL" // 마스터 패스 클래스 풀
  | "AD_SHARE" // 크리에이터 페이지 광고 수익 배분
  | "PAID_RECIPE"
  | "CLASS_SALE"
  | "TIP"
  | "COMMERCE_SALE" // 판매자 정산(사업자)
  | "COMMERCE_ATTRIBUTION" // 레시피 → 구매 기여 수수료
  | "BOOKING_SALE"
  | "TIEUP"
  | "DATA_LICENSE"
  | "DATA_API" // v3 데이터 API 매출 중 동의 크리에이터 몫
  | "TEAM_POOL" // v3 팀 이용권 매출 중 클래스 크리에이터 몫(시청 분 기준)
  | "LIVE_SALE" // v4 라이브 강좌 판매(크리에이터 몫)
  | "SPONSORSHIP"; // v4 브랜드 협찬비 중 크리에이터 몫(85%)

export interface Statement {
  id: number;
  month: string;
  gross: number; // 스트림 합계
  carriedOver: number; // 지난달 이월(최소 지급액 미달·마이너스)
  adjustments: number; // 환불 회수 등
  withholdingTax: number; // 개인 3.3%
  vat: number; // 사업자 부가세(별도 세금계산서)
  payable: number;
  status: "OPEN" | "CLOSED" | "PAID" | "CARRIED";
  payoutDate?: string;
  lines: { stream: RevenueStream; description: string; amount: number }[];
}

// ───────── 슈퍼 마스터 ─────────
export interface MasterDashboard {
  month: string;
  gmv: number; // 총 거래액(VAT 포함)
  netRevenue: number; // 플랫폼 순매출
  creatorPayouts: number;
  byStream: { stream: string; gross: number; platformNet: number }[];
  subscribers: { plan: PlanCode; count: number }[];
  mau: number;
  pendingModeration: number;
  pendingCampaigns: number;
  pendingPayouts: number;
}
export interface RevenuePolicy {
  vatRate: number;
  channelFeeRate: Record<Channel, number>;
  subPoolRate: Record<Exclude<PlanCode, "FREE">, number>;
  classPoolRateMaster: number;
  points: Record<"QUALIFIED_VIEW" | "SAVE" | "COOK_COMPLETE" | "RATE", number>;
  verifiedMultiplier: number;
  adCreatorShare: number;
  paidRecipeCreatorShare: number;
  classCreatorShare: number;
  tipCreatorShare: number;
  commissionRate: Record<ProductCategory, number>;
  attributionShareOfCommission: number;
  attributionWindowDays: number;
  bookingCommissionRate: number;
  tieupCreatorShare: number;
  dataLicenseCreatorShare: number;
  partnerProCommissionDiscount: number;
  withholdingRate: number;
  minPayout: number;
  payoutDayOfMonth: number;
  adFrequencyCapPerDay: number;
  adMaxPerCards: number;
  cpmKrw: number;
  cpcKrw: number;
  cpcookKrw: number;
}

// ───────── 찾기 자동완성 · 인기 검색어(화면 언어별) ─────────
/** 자동완성 레시피 한 줄: match — TITLE(제목) · CHOSUNG(초성) · INGREDIENT(재료, ingredient 에 그 재료 이름) */
export interface SearchHit { recipe: RecipeCard; match: "TITLE" | "CHOSUNG" | "INGREDIENT"; ingredient?: string | null }
/** alias: 대표 이름이 아니라 별칭으로 맞았을 때 맞은 별칭(예: "비엔" → 소시지, alias 비엔나소시지) */
export interface SearchIngredient { slug: string; name: string; recipeCount: number; alias?: string | null }
export interface SearchAutocomplete {
  q: string; lang: string;
  /** 많이 찾은 검색어 중 앞부분이 맞는 말(최대 3) */
  terms: string[];
  ingredients: SearchIngredient[];
  recipes: SearchHit[];
  /** 엔터로 찾았을 때의 결과 수(/recipes?q= 와 같은 기준) */
  total: number;
}
/** change: UP·DOWN·SAME·NEW. filled=true 면 검색이 모자라 인기 레시피 이름으로 채운 말(순위 변화 없음) */
export interface SearchTrendTerm { rank: number; term: string; change?: "UP" | "DOWN" | "SAME" | "NEW" | null; diff: number; filled: boolean }
export interface SearchTrending {
  lang: string;
  /** SEARCHES: 최근 7일 검색 기준 · POPULAR: 아직 검색이 적어 인기 레시피로 고름 */
  basis: "SEARCHES" | "POPULAR";
  terms: SearchTrendTerm[];
  /** 많이 찾는 레시피(최근 7일 검색으로 고른 사람 수 → 모자라면 많이 만든 레시피) */
  recipes: RecipeCard[];
  updatedAt: string;
}

/**
 * v4 계약 — 분석서(세계 레시피 앱 비교)에서 v3까지 빠졌던 기능.
 * 다른 회사의 상표·고유 용어·문구·사진·특허 기능은 쓰지 않고 일반 개념으로 새로 설계했다.
 * 라이선스·상표·표절 관련 도구는 만들지 않는다(사용자 결정, docs/FEATURES.md 6장).
 * 바꾸지 말 것: 꼭 필요하면 필드 추가만, FEATURES.md "계약 변경 기록"에 한 줄.
 */
import type { CreatorSummary, Level, Page, Product, RecipeCard, BatchKind, Category } from "./types";
import type { PublicUser } from "./v3";

// ═════════════════════ A. 커머스·마케팅 ═════════════════════

// ───────── A1. 라이브 강좌 ─────────
export type LiveStatus = "SCHEDULED" | "LIVE" | "ENDED" | "CANCELED";
export interface LiveSession {
  id: number;
  title: string;
  summary: string;
  coverUrl?: string;
  creator: CreatorSummary;
  classId?: number; // 클래스에 딸린 라이브면(그 클래스 구매자·마스터 패스는 무료)
  startsAt: string;
  minutes: number;
  priceKrw: number; // 0 = 무료
  includedInMaster: boolean; // 마스터 패스 무료 시청
  capacity?: number; // 비면 무제한
  rsvpCount: number;
  status: LiveStatus;
  level: Level;
  /** 보는 사람 기준 */
  rsvpByMe: boolean;
  access: "FREE" | "PURCHASED" | "MASTER" | "CLASS_OWNER" | "CREATOR" | "LOCKED";
  replayLessonId?: number; // 끝난 뒤 다시 보기(클래스 강의) — 없으면 replayUrl
  replayAvailable: boolean;
  replayUrl?: string; // 다시 보기 외부 주소(https) — 권한 있는 사람에게만
}
/** 입장 링크는 시작 10분 전부터, 권한이 있을 때만(아니면 403 PLAN_REQUIRED / 409 NOT_READY). 외부 방송 주소를 그대로 준다. */
export interface LiveJoin { url: string; opensAt: string; endsAt: string }
export interface LiveInput {
  title: string; summary: string; coverUploadId?: string; classId?: number; startsAt: string; minutes: number;
  priceKrw: number; includedInMaster: boolean; capacity?: number; level: Level;
  streamUrl: string; // https만, 크리에이터가 쓰는 방송 서비스 주소(내부망 주소는 422)
}

// ───────── A2. 성과형 판촉 쿠폰(구매 연동) ─────────
export type PromotionStatus = "PENDING" | "ACTIVE" | "PAUSED" | "ENDED" | "REJECTED";
export interface Promotion {
  id: number;
  brand: CreatorSummary; // 쿠폰을 낸 사업자(자기 상품에만 낼 수 있음)
  product: Product;
  title: string; // 예: "누룩 2,000원 할인"
  discountKrw: number;
  minQty: number;
  startsAt: string;
  endsAt: string;
  remaining: number; // 남은 쿠폰 수
  claimedByMe: boolean;
  status: PromotionStatus;
}
export interface PromotionInput { productId: number; title: string; discountKrw: number; minQty: number; quantity: number; startsAt: string; endsAt: string }
export interface MyCoupon { id: number; promotion: Promotion; claimedAt: string; expiresAt: string; usedAt?: string; orderNo?: string }
/** 판촉 성과: 노출→받기→사용→매출, 성과 수수료(사용된 주문 금액의 5%)와 ROAS */
export interface PromotionReport {
  promotionId: number; impressions: number; claims: number; redemptions: number;
  salesKrw: number; discountKrw: number; feeKrw: number; roas: number | null;
  daily: { date: string; claims: number; redemptions: number; salesKrw: number }[];
}

// ───────── A3. 브랜드 협찬 매칭 ─────────
export type BriefStatus = "OPEN" | "CLOSED";
export interface SponsorBrief {
  id: number;
  brand: CreatorSummary;
  title: string;
  description: string;
  product?: Product;
  category?: Category;
  feeKrw: number; // 크리에이터 1명당 협찬비(부가세 포함) — 플랫폼 15%, 크리에이터 85%
  slots: number;
  acceptedCount: number;
  applyBy: string;
  deliverBy: string;
  requirements: string[];
  status: BriefStatus;
  appliedByMe?: boolean; // 크리에이터 기준
}
export interface SponsorBriefInput { title: string; description: string; productId?: number; category?: Category; feeKrw: number; slots: number; applyBy: string; deliverBy: string; requirements: string[] }
export type SponsorshipStatus = "APPLIED" | "REJECTED" | "ACCEPTED_UNPAID" | "ACCEPTED" | "DELIVERED" | "COMPLETED" | "CANCELED";
export interface SponsorApplication {
  id: number;
  brief: SponsorBrief;
  creator: CreatorSummary;
  pitch: string;
  sampleRecipeIds: number[];
  status: SponsorshipStatus;
  deliveredRecipe?: RecipeCard; // 협찬 레시피(검수 통과 후 COMPLETED → 정산)
  createdAt: string;
}
/** 레시피 카드·상세에 붙는 협찬 표시(표시광고법상 '광고' 표기) */
export interface SponsorLabel { brand: string; label: "광고"; briefId: number }

// ───────── A4. 체험단 · 입점 심사 ─────────
export type TesterCampaignStatus = "RECRUITING" | "SELECTED" | "REVIEWING" | "ENDED";
export interface TesterCampaign {
  id: number;
  brand: CreatorSummary;
  product: Product;
  title: string;
  description: string;
  slots: number;
  applicants: number;
  applyBy: string;
  reviewBy: string;
  questions: string[]; // 지원할 때 답할 질문(최대 3개)
  status: TesterCampaignStatus;
  myApplication?: { id: number; status: TesterApplication["status"] };
}
export interface TesterCampaignInput { productId: number; title: string; description: string; slots: number; applyBy: string; reviewBy: string; questions: string[] }
export interface TesterApplication {
  id: number;
  campaign: TesterCampaign;
  user: PublicUser;
  answers: string[];
  status: "APPLIED" | "SELECTED" | "NOT_SELECTED" | "REVIEWED";
  /** 배송지 — 선정된 뒤 지원자가 입력, 그 브랜드만 보고, 캠페인 종료 30일 뒤 지운다 */
  shipping?: { name: string; phone: string; address: string };
  createdAt: string;
}
export interface ProductReview {
  id: number; product: { id: number; title: string }; user: PublicUser; rating: number; text: string; photoUrl?: string;
  tester: boolean; // 체험단 리뷰면 '체험단' 표시(무상 제공 고지)
  createdAt: string;
}
export type ProductReviewStatus = "PENDING_REVIEW" | "APPROVED" | "REJECTED";

// ───────── A5. 디지털 매거진 ─────────
export interface MagazineIssueCard { slug: string; title: string; month: string; coverUrl?: string; intro: string; publishedAt?: string }
export interface MagazineSection { heading: string; body: string; recipes: RecipeCard[]; guideSlugs: string[] }
export interface MagazineIssue extends MagazineIssueCard {
  sections: MagazineSection[]; // FREE는 첫 섹션만, 나머지는 locked
  locked: boolean;
}
export interface MagazineInput { slug: string; title: string; month: string; coverUploadId?: string; coverUrl?: string; intro: string; published: boolean; sections: { heading: string; body: string; recipeIds: number[]; guideSlugs: string[] }[] }

// ───────── A6. 레시피 도구 · 지역 ─────────
export interface RecipeTools { tools: string[]; products: Product[] } // 도구 이름 + 마켓 주방용품 중 맞는 상품
export interface RegionCount { country: string; region: string; count: number }
export interface CountryCount { country: string; count: number }
/** 재료 고르는 법(농진청 「농식품 이달의 식재료」) — ingredient: 레시피에 적힌 재료 이름, months: 제철 달 */
export interface IngredientGuide { ingredient: string; name: string; months: number[]; choose: string[]; prep: string[]; eat: string[] }
export interface RecipeGuides { guides: IngredientGuide[]; source: { name: string; url: string; license: string; attribution: string } | null }

// ───────── A7. 바코드 ─────────
export interface BarcodeLookup { product: Product | null; ingredientSlug?: string }

// ───────── A8. 브랜드 분석 ─────────
export type BrandTier = "ROYAL" | "GOLD" | "STANDARD"; // 연간 집행액 1천만 원 이상 / 3백만 원 이상 / 그 밖
export interface BrandInsight {
  brandId: number; name: string; tier: BrandTier; yearSpendKrw: number;
  byChannel: { channel: "ADS" | "PROMOTION" | "SPONSORSHIP" | "TESTER" | "B2B"; krw: number }[];
  funnel: { impressions: number; clicks: number; saves: number; cooks: number; purchases: number; salesKrw: number };
}

// ═════════════════════ B. 발효·양조 ═════════════════════

// ───────── B1. 페어링(음식 ↔ 음료) ─────────
export type FlavorTag = "SPICY" | "SALTY" | "OILY" | "SWEET" | "SOUR" | "UMAMI" | "SMOKY" | "LIGHT" | "RICH";
export interface Drink {
  slug: string; name: string; alcoholic: boolean; abvRange?: string; description: string;
  flavors: FlavorTag[]; // 이 음료와 잘 맞는 음식 맛
  guideSlug?: string; // 직접 빚는 법 가이드
}
export interface Pairing { drink: Drink; reason: string; score: number; flavors?: FlavorTag[] } // 점수 0~100, flavors: reason에 든 맛 code
export interface RecipePairings { flavors: FlavorTag[]; drinks: Pairing[]; products: Product[] } // 미성년·비로그인은 무알코올만
export interface DrinkPairings { drink: Drink; recipes: RecipeCard[] }

// ───────── B2. 재료 재고 ─────────
export type InventoryCategory = "BREWING" | "BAKING" | "FERMENTING" | "GENERAL";
export interface InventoryItem {
  id: number; name: string; ingredientSlug?: string; category: InventoryCategory;
  qty: number; unit: "g" | "kg" | "ml" | "L" | "ea";
  lowAt?: number; // 이 수량 아래로 내려가면 알림
  bestBefore?: string; lot?: string; note?: string; updatedAt: string;
  low: boolean; expiringSoon: boolean; // 7일 안
}
export type InventoryInput = Pick<InventoryItem, "name" | "ingredientSlug" | "category" | "qty" | "unit" | "lowAt" | "bestBefore" | "lot" | "note">;
export interface InventoryUseResult { used: { itemId: number; name: string; qty: number; unit: string }[]; missing: { name: string; needG: number }[] }

// ───────── B3. 스타일 가이드(자체 작성) ─────────
export interface FermentStyle { code: string; name: string; kind: BatchKind; og: [number, number]; fg: [number, number]; abv: [number, number]; description: string }

// ───────── B4. 시음·발효 음식 기록장 ─────────
export type TastingKind = "MAKGEOLLI" | "YAKJU" | "FRUIT_WINE" | "WINE" | "BEER" | "CIDER" | "MEAD" | "KOMBUCHA" | "KIMCHI" | "JANG" | "BREAD" | "OTHER";
export interface TastingNote {
  id: number; name: string; kind: TastingKind; maker?: string; // 마신 것·만든 곳은 사용자가 적는 글(브랜드 DB 없음)
  abv?: number; rating: number; // 1~5
  scores: { sweet: number; sour: number; body: number; fizz: number; aroma: number }; // 0~5
  notes?: string; photoUrl?: string; batchId?: number; tastedAt: string;
}
export type TastingInput = Omit<TastingNote, "id" | "photoUrl"> & { photoUploadId?: string };
export interface TastingStats { total: number; byKind: { kind: TastingKind; count: number; avgRating: number }[]; topRated: TastingNote[]; avgScores: TastingNote["scores"] }

// ───────── B5. 양조 레시피 라이브러리 ─────────
export interface BrewRecipe {
  id: number; name: string; kind: BatchKind; style?: string; author: PublicUser;
  summary: string; volumeL?: number; og?: number; fg?: number; abv?: number;
  ingredients: { name: string; grams?: number; amount?: string }[];
  timeline: { afterDays: number; text: string }[];
  likes: number; likedByMe: boolean; clones: number; createdAt: string;
  fromBatchId?: number;
}
export interface BrewRecipeQuery { kind?: BatchKind; q?: string; sort?: "POPULAR" | "NEW"; page?: number }

// ───────── B6. 측정 기기 연동(범용) ─────────
/** 비중계·온도계 등 기기가 이 주소로 측정값을 보낸다(배치마다 토큰 1개, 1분에 1번까지) */
export interface DeviceToken { batchId: number; token: string; endpoint: string; createdAt: string; lastReadingAt?: string }
export interface DeviceReading { token: string; gravity?: number; tempC?: number; ph?: number }

// ───────── B7. 계절 음료(절기·명절 술과 음료) ─────────
export interface SeasonalDrink { name: string; occasion: string; alcoholic: boolean; description: string; guideSlug?: string }

export type { Page };

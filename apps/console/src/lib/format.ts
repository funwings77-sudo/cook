import type {
  Access, Allergen, BillingModel, Course, Diet, Employment, IngredientGroup, JobApplication, JobRole, Placement, PlanCode, ProductCategory,
  RecipeStatus, RevenueStream, Statement,
} from "@sotdam/shared";
import { won } from "@sotdam/shared";

export { won };

export const num = (n: number | undefined | null) => (n ?? 0).toLocaleString("ko-KR");
export const pct = (ratio: number, digits = 1) =>
  Number.isFinite(ratio) ? `${(ratio * 100).toFixed(digits).replace(/\.0+$/, "")}%` : "–";
export const wonOrDash = (n: number | undefined | null) => (n === undefined || n === null ? "–" : won(n));

/** 이번 달 YYYY-MM (로컬 시간 기준). */
export function thisMonth(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return thisMonth(d);
}
export function monthLabel(month: string): string {
  const [y, m] = month.split("-");
  return y && m ? `${y}년 ${Number(m)}월` : month;
}
export function dateLabel(iso?: string): string {
  if (!iso) return "–";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("ko-KR", { year: "numeric", month: "short", day: "numeric" });
}
export function dateTimeLabel(iso?: string): string {
  if (!iso) return "–";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("ko-KR", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

export const streamLabel: Record<string, string> = {
  SUB_POOL: "구독 크리에이터 풀",
  CLASS_POOL: "마스터 패스 클래스 풀",
  AD_SHARE: "광고 수익 배분",
  PAID_RECIPE: "단품 레시피",
  CLASS_SALE: "클래스 판매",
  TIP: "응원",
  COMMERCE_SALE: "상품 판매 정산",
  COMMERCE_ATTRIBUTION: "레시피 구매 기여",
  BOOKING_SALE: "체험 예약 정산",
  DATA_LICENSE: "데이터 라이선스",
  // 마스터 대시보드에서 올 수 있는 거래 단위 이름
  SUBSCRIPTION: "구독(월 인식 기준)",
  COMMERCE: "커머스 중개",
  TIEUP: "브랜드 타이업",
  RECIPE: "단품 레시피",
  CLASS: "클래스",
  ORDER: "커머스 주문",
  BOOKING: "체험 예약",
  PARTNER_PRO: "파트너 프로",
  DATA_API: "데이터 API 배분",
  TEAM_POOL: "팀 이용권 클래스 배분",
  // v3 사업자(B2B) 거래 단위(마스터 대시보드)
  JOB_POST: "채용 공고",
  HIRING_PLAN: "채용 이용권",
  TEAM_SEATS: "팀 이용권",
  API_PLAN: "데이터 API 요금제",
  AD: "광고",
  ADS: "광고",
  // v4
  LIVE_SALE: "라이브 강좌",
  SPONSORSHIP: "브랜드 협찬",
  LIVE: "라이브 강좌",
  PROMOTION: "판촉 쿠폰 수수료",
};
export const streamName = (s: string) => streamLabel[s] ?? s;

/** 스트림 색: 팔레트 안에서만 고른다. 토마토는 위험 전용이라 쓰지 않는다. */
const STREAM_COLOR: Record<string, string> = {
  SUB_POOL: "#1f3a2e",
  CLASS_POOL: "#4f7a63",
  AD_SHARE: "#f0b429",
  PAID_RECIPE: "#111413",
  CLASS_SALE: "#5b605c",
  TIP: "#c99a2e",
  COMMERCE_SALE: "#8fa99a",
  COMMERCE_ATTRIBUTION: "#e3c88a",
  BOOKING_SALE: "#2f5544",
  TIEUP: "#a3a79f",
  DATA_LICENSE: "#cfc8b8",
  DATA_API: "#6b7f73",
  TEAM_POOL: "#b8a46a",
  LIVE_SALE: "#7d8f5a",
  SPONSORSHIP: "#d9a441",
};
const FALLBACK = ["#1f3a2e", "#f0b429", "#4f7a63", "#111413", "#c99a2e", "#8fa99a", "#5b605c", "#e3c88a", "#2f5544", "#a3a79f", "#cfc8b8"];
export function streamColor(s: string, i = 0): string {
  return STREAM_COLOR[s] ?? FALLBACK[i % FALLBACK.length];
}

export const recipeStatusLabel: Record<RecipeStatus, string> = {
  DRAFT: "작성 중",
  REVIEW: "검수 중",
  PUBLISHED: "공개",
  REJECTED: "반려",
  HIDDEN: "숨김",
  PRIVATE: "개인용",
};
export const accessLabel: Record<Access, string> = { FREE: "무료", PREMIUM: "구독", PAID: "단품 구매" };
export const statementStatusLabel: Record<Statement["status"], string> = {
  OPEN: "집계 중",
  CLOSED: "마감·지급 대기",
  PAID: "지급 완료",
  CARRIED: "다음 달로 이월",
};
export const productCategoryLabel: Record<ProductCategory, string> = {
  FOOD: "식품",
  MEALKIT: "밀키트",
  KITCHENWARE: "주방용품",
  APPLIANCE: "가전",
  TRADITIONAL_LIQUOR: "전통주",
};
export const placementLabel: Record<Placement, string> = {
  FEED: "홈 피드",
  RECIPE_INGREDIENT: "레시피 재료 추천",
  SEARCH_TOP: "검색 상단",
  SHORTS: "숏폼 피드",
};
export const billingLabel: Record<BillingModel, string> = {
  CPM: "노출 1,000회당(CPM)",
  CPC: "클릭당(CPC)",
  CPCOOK: "요리 완료당(CPCOOK)",
  FLAT: "기간 정액",
};
export const campaignStatusLabel = {
  PENDING: "심사 대기",
  ACTIVE: "집행 중",
  PAUSED: "일시 중지",
  REJECTED: "반려",
  ENDED: "종료",
} as const;
export const campaignStatusTone = {
  PENDING: "saffron",
  ACTIVE: "olive",
  PAUSED: "neutral",
  REJECTED: "tomato",
  ENDED: "ink",
} as const;
export const planLabel: Record<PlanCode, string> = { FREE: "무료", PLUS: "플러스", FAMILY: "패밀리", MASTER: "마스터 패스" };

/**
 * 스튜디오 설명용 기본 정책 값. 실제 정산은 서버의 RevenuePolicy로 계산된다.
 * (스튜디오 계정은 /master/policy를 읽을 수 없어 기본값을 안내용으로만 쓴다.)
 */
export const DEFAULT_RATES = {
  vatRate: 0.1,
  subPoolRate: 0.5,
  masterRecipePool: 0.35,
  masterClassPool: 0.35,
  points: { COOK_COMPLETE: 10, SAVE: 3, RATE: 2, QUALIFIED_VIEW: 1 },
  verifiedMultiplier: 1.2,
  adCreatorShare: 0.5,
  paidRecipeCreatorShare: 0.7,
  classCreatorShare: 0.7,
  tipCreatorShare: 0.9,
  commissionRate: { FOOD: 0.12, MEALKIT: 0.12, KITCHENWARE: 0.1, APPLIANCE: 0.06, TRADITIONAL_LIQUOR: 0.1 } as Record<ProductCategory, number>,
  partnerProDiscount: 0.02,
  attributionShare: 0.3,
  attributionWindowDays: 7,
  bookingCommissionRate: 0.1,
  tieupCreatorShare: 0.7,
  dataLicenseCreatorShare: 0.5,
  withholdingRate: 0.033,
  minPayout: 10000,
  payoutDay: 15,
  partnerProMonthly: 49000,
} as const;

const R = DEFAULT_RATES;
export const streamHow: Record<RevenueStream, string> = {
  SUB_POOL: `구독료에서 부가세(÷${1 + R.vatRate})와 스토어·결제 수수료를 뺀 순매출의 ${pct(R.subPoolRate)}가 크리에이터 풀이에요. 구독자 한 명 한 명의 돈은 그 사람이 실제로 쓴 크리에이터에게만 나뉘어요(사용자 중심 배분). 점수: 요리 완료 ${R.points.COOK_COMPLETE} · 저장 ${R.points.SAVE} · 별점 ${R.points.RATE} · 30초 이상 보기 ${R.points.QUALIFIED_VIEW}, 검증된 레시피 ×${R.verifiedMultiplier}.`,
  CLASS_POOL: `마스터 패스 순매출의 ${pct(R.masterRecipePool)}는 레시피 풀, ${pct(R.masterClassPool)}는 클래스 풀이에요. 클래스 풀은 내 클래스를 시청한 분(분 단위) 비율로 나눠요.`,
  AD_SHARE: `내 크리에이터 페이지와 레시피에 붙은 광고 순수익의 ${pct(R.adCreatorShare)}를 드려요. 광고는 무료 회원에게만, 요리 모드에서는 절대 나오지 않아요.`,
  PAID_RECIPE: `단품 레시피 판매 순매출(부가세·결제 수수료 제외)의 ${pct(R.paidRecipeCreatorShare)}.`,
  CLASS_SALE: `클래스 단품 판매 순매출의 ${pct(R.classCreatorShare)}.`,
  TIP: `응원 금액 순매출의 ${pct(R.tipCreatorShare)}.`,
  COMMERCE_SALE: `상품 판매가에서 카테고리별 수수료(식품·밀키트 ${pct(R.commissionRate.FOOD)}, 주방용품 ${pct(R.commissionRate.KITCHENWARE)}, 가전 ${pct(R.commissionRate.APPLIANCE)}, 전통주 ${pct(R.commissionRate.TRADITIONAL_LIQUOR)})를 뺀 금액. 파트너 프로는 수수료 −${R.partnerProDiscount * 100}%p.`,
  COMMERCE_ATTRIBUTION: `내 레시피를 보고 ${R.attributionWindowDays}일 안에 재료·도구를 산 경우, 플랫폼 수수료의 ${pct(R.attributionShare)}를 기여 수익으로 드려요.`,
  BOOKING_SALE: `체험 예약 금액에서 예약 수수료 ${pct(R.bookingCommissionRate)}를 뺀 금액.`,
  TIEUP: `플랫폼이 연결한 브랜드 협업 금액의 ${pct(R.tieupCreatorShare)}.`,
  DATA_LICENSE: `데이터 라이선스 수익의 ${pct(R.dataLicenseCreatorShare)}를 동의한 크리에이터에게 기여도대로 나눠요(설정에서 동의).`,
  DATA_API: "사업자 데이터 API(PRO) 매출(부가세 제외)의 50%를, 그 달 API로 내보낸 내 레시피 수만큼 나눠요. 데이터 라이선스 참여에 동의한 무료 공개 레시피만 대상이에요.",
  TEAM_POOL: "회사 팀 이용권 매출(부가세 제외)의 50%를, 그 달 팀원들이 내 클래스를 본 시간(분) 비율로 나눠요.",
  LIVE_SALE: "유료 라이브 판매 순매출(부가세·결제 수수료 제외)의 80%.",
  SPONSORSHIP: "브랜드 협찬비(부가세 제외)의 85%. 협찬 레시피가 검수를 통과한 달에 정산돼요.",
};

export const STUDIO_STREAMS: RevenueStream[] = [
  "SUB_POOL", "CLASS_POOL", "AD_SHARE", "PAID_RECIPE", "CLASS_SALE", "TIP",
  "COMMERCE_SALE", "COMMERCE_ATTRIBUTION", "BOOKING_SALE", "TIEUP", "DATA_LICENSE", "DATA_API", "TEAM_POOL", "LIVE_SALE", "SPONSORSHIP",
];

/** datetime-local 값 → ISO-8601(UTC). */
export function localToIso(v: string): string {
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? v : d.toISOString();
}

// ───────── v3 라벨 ─────────

/** 식약처 알레르기 표시 대상 19종 */
export const allergenLabel: Record<Allergen, string> = {
  EGG: "알류(달걀)", MILK: "우유", BUCKWHEAT: "메밀", PEANUT: "땅콩", SOY: "대두", WHEAT: "밀", MACKEREL: "고등어", CRAB: "게",
  SHRIMP: "새우", PORK: "돼지고기", PEACH: "복숭아", TOMATO: "토마토", SULFITE: "아황산류", WALNUT: "호두", CHICKEN: "닭고기",
  BEEF: "쇠고기", SQUID: "오징어", SHELLFISH: "조개류(굴·전복·홍합 포함)", PINE_NUT: "잣",
};
export const ALLERGENS = Object.keys(allergenLabel) as Allergen[];

export const dietLabel: Record<Diet, string> = {
  VEGAN: "비건", VEGETARIAN: "채식", PESCATARIAN: "해산물 채식", GLUTEN_FREE: "글루텐 없음", DAIRY_FREE: "유제품 없음", LOW_CARB: "저탄수",
};
export const DIETS = Object.keys(dietLabel) as Diet[];

export const courseLabel: Record<Course, string> = {
  RICE: "밥", NOODLE: "면", MAIN: "주요리", SIDE: "반찬", SOUP: "국·찌개", SALAD: "샐러드", BREAD: "빵", DESSERT: "디저트",
  DRINK: "음료·술", SAUCE: "소스·양념", PRESERVE: "저장식(장아찌·청)",
};
export const COURSES = Object.keys(courseLabel) as Course[];

export const ingredientGroupLabel: Record<IngredientGroup, string> = {
  GRAIN: "곡물", VEGETABLE: "채소", FRUIT: "과일", MEAT: "고기", SEAFOOD: "해산물", DAIRY_EGG: "유제품·달걀", SOY_LEGUME: "콩",
  NUT_SEED: "견과·씨앗", SEASONING: "양념", OIL: "기름", FERMENT_STARTER: "발효 종균(누룩 등)", LIQUOR_BASE: "술 재료", HERB_SPICE: "허브·향신료", OTHER: "기타",
};

export const jobRoleLabel: Record<JobRole, string> = {
  COOK: "조리", PREP: "주방 보조·손질", PASTRY: "제과", BAKER: "제빵", BREWER: "양조", SOMMELIER: "소믈리에·주류", HALL: "홀", INSTRUCTOR: "강사", OTHER: "기타",
};
export const employmentLabel: Record<Employment, string> = { FULL_TIME: "정규직", PART_TIME: "파트타임", CONTRACT: "계약직", INTERN: "인턴" };
export const jobStatusLabel = { DRAFT: "작성 중", OPEN: "게시 중", CLOSED: "마감", EXPIRED: "기간 끝남" } as const;
export const jobStatusTone = { DRAFT: "neutral", OPEN: "olive", CLOSED: "ink", EXPIRED: "neutral" } as const;
export const applicationStatusLabel: Record<JobApplication["status"], string> = {
  SUBMITTED: "새 지원", REVIEWING: "검토 중", INTERVIEW: "면접", REJECTED: "불합격", HIRED: "합격",
};

/** 날짜만(YYYY-MM-DD) → 짧은 표시 */
export function dayLabel(iso: string): string {
  const d = new Date(iso.length === 10 ? iso + "T00:00:00" : iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString("ko-KR", { month: "numeric", day: "numeric" });
}

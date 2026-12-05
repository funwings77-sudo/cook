import type {
  BrandInsight, BrandTier, BriefStatus, LiveStatus, ProductReviewStatus, PromotionStatus, SponsorshipStatus, TesterApplication, TesterCampaignStatus,
} from "@sotdam/shared";
import type { Tone } from "@/components/ui";

// ───────── v4 라벨·규칙(docs/FEATURES.md 6~10장) ─────────

/** 라이브 가격 단계(서버도 같은 값만 받음) */
export const LIVE_PRICE_STEPS = [0, 5_900, 9_900, 19_900, 29_900] as const;
/** 판촉 성과 수수료: 쿠폰이 쓰인 주문 금액의 5% */
export const PROMO_FEE_RATE = 0.05;
/** 협찬비 나눔: 크리에이터 85% · 플랫폼 15% */
export const SPONSOR_CREATOR_SHARE = 0.85;
/** 브랜드 등급 기준(연간 집행액) */
export const TIER_ROYAL_KRW = 10_000_000;
export const TIER_GOLD_KRW = 3_000_000;

export const liveStatusLabel: Record<LiveStatus, string> = { SCHEDULED: "예정", LIVE: "방송 중", ENDED: "끝남", CANCELED: "취소됨" };
export const liveStatusTone: Record<LiveStatus, Tone> = { SCHEDULED: "saffron", LIVE: "olive", ENDED: "neutral", CANCELED: "ink" };

export const promoStatusLabel: Record<PromotionStatus, string> = { PENDING: "심사 중", ACTIVE: "진행 중", PAUSED: "멈춤", ENDED: "끝남", REJECTED: "반려" };
export const promoStatusTone: Record<PromotionStatus, Tone> = { PENDING: "saffron", ACTIVE: "olive", PAUSED: "neutral", ENDED: "neutral", REJECTED: "ink" };

export const briefStatusLabel: Record<BriefStatus, string> = { OPEN: "모집 중", CLOSED: "마감" };
export const briefStatusTone: Record<BriefStatus, Tone> = { OPEN: "olive", CLOSED: "neutral" };

export const sponsorshipStatusLabel: Record<SponsorshipStatus, string> = {
  APPLIED: "지원함", REJECTED: "거절됨", ACCEPTED_UNPAID: "수락 · 결제 대기", ACCEPTED: "진행 중(결제 완료)",
  DELIVERED: "레시피 제출 · 검수 중", COMPLETED: "완료 · 정산 대상", CANCELED: "취소·환불",
};
export const sponsorshipStatusTone: Record<SponsorshipStatus, Tone> = {
  APPLIED: "saffron", REJECTED: "neutral", ACCEPTED_UNPAID: "saffron", ACCEPTED: "olive", DELIVERED: "sage", COMPLETED: "olive", CANCELED: "ink",
};

export const testerStatusLabel: Record<TesterCampaignStatus, string> = { RECRUITING: "모집 중", SELECTED: "선정 완료", REVIEWING: "리뷰 기간", ENDED: "끝남" };
export const testerStatusTone: Record<TesterCampaignStatus, Tone> = { RECRUITING: "olive", SELECTED: "sage", REVIEWING: "saffron", ENDED: "neutral" };
export const testerAppLabel: Record<TesterApplication["status"], string> = { APPLIED: "지원", SELECTED: "선정", NOT_SELECTED: "미선정", REVIEWED: "리뷰 완료" };
export const testerAppTone: Record<TesterApplication["status"], Tone> = { APPLIED: "neutral", SELECTED: "olive", NOT_SELECTED: "neutral", REVIEWED: "sage" };

export const productReviewLabel: Record<ProductReviewStatus, string> = { PENDING_REVIEW: "심사 중", APPROVED: "승인", REJECTED: "반려" };
export const productReviewTone: Record<ProductReviewStatus, Tone> = { PENDING_REVIEW: "saffron", APPROVED: "olive", REJECTED: "ink" };

export const tierLabel: Record<BrandTier, string> = { ROYAL: "로열", GOLD: "골드", STANDARD: "스탠다드" };
export const tierTone: Record<BrandTier, Tone> = { ROYAL: "ink", GOLD: "saffron", STANDARD: "neutral" };
export const tierRule: Record<BrandTier, string> = {
  ROYAL: "연간 집행액 1,000만 원 이상",
  GOLD: "연간 집행액 300만 원 이상",
  STANDARD: "연간 집행액 300만 원 미만",
};

export type Channel = BrandInsight["byChannel"][number]["channel"];
export const channelLabel: Record<Channel, string> = { ADS: "광고", PROMOTION: "판촉 쿠폰", SPONSORSHIP: "협찬", TESTER: "체험단", B2B: "B2B 이용권" };
export const channelColor: Record<Channel, string> = { ADS: "#1f3a2e", PROMOTION: "#e8a33d", SPONSORSHIP: "#6b8f71", TESTER: "#b9c9b4", B2B: "#7a7a72" };

/** https만, 내부망·로컬 주소는 서버가 다시 막는다(422). 화면에서는 형식만 먼저 본다. */
export function httpsProblem(v: string, what = "주소"): string | undefined {
  const s = v.trim();
  if (!s) return `${what}를 넣어 주세요.`;
  let u: URL;
  try { u = new URL(s); } catch { return `${what} 형식이 올바르지 않아요. https://로 시작하는 주소를 넣어 주세요.`; }
  if (u.protocol !== "https:") return `${what}는 https://로 시작해야 해요.`;
  const h = u.hostname.toLowerCase();
  if (h === "localhost" || h.endsWith(".local") || /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|0\.)/.test(h)) return "내부망·내 컴퓨터 주소는 쓸 수 없어요.";
  return undefined;
}

/** 쉼표·줄바꿈으로 나눈 목록 */
export function splitList(s: string): string[] {
  return s.split(/[,\n]/).map((x) => x.trim()).filter(Boolean);
}

/** ISO → datetime-local 값(로컬 시간) */
export function isoToLocal(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

export const todayStr = () => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

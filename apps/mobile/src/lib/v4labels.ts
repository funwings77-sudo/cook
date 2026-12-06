import { useEffect, useState } from "react";
import type {
  BatchKind, FlavorTag, InventoryCategory, InventoryItem, LiveSession, NotificationType, Product, TastingKind, TesterApplication, TesterCampaignStatus,
} from "@sotdam/shared";
import { localized, t, won } from "@sotdam/shared";

/** v4 화면에서 쓰는 쉬운 한국어 이름표(웹과 같은 낱말). */

export const flavorLabel: Record<FlavorTag, string> = localized({
  SPICY: "매운맛", SALTY: "짠맛", OILY: "기름진 맛", SWEET: "단맛", SOUR: "신맛", UMAMI: "감칠맛", SMOKY: "불향", LIGHT: "산뜻함", RICH: "진한 맛",
});

export const inventoryCategoryLabel: Record<InventoryCategory, string> = localized({ BREWING: "양조", BAKING: "제빵", FERMENTING: "발효", GENERAL: "일반" });
export const INVENTORY_CATEGORIES = Object.keys(inventoryCategoryLabel) as InventoryCategory[];
export const INVENTORY_UNITS: InventoryItem["unit"][] = ["g", "kg", "ml", "L", "ea"];
export const unitLabel: Record<InventoryItem["unit"], string> = localized({ g: "g", kg: "kg", ml: "ml", L: "L", ea: "개" });

export const tastingKindLabel: Record<TastingKind, string> = localized({
  MAKGEOLLI: "막걸리", YAKJU: "약주", FRUIT_WINE: "과실주", WINE: "포도주", BEER: "맥주", CIDER: "사과술", MEAD: "꿀술", KOMBUCHA: "콤부차",
  KIMCHI: "김치", JANG: "장", BREAD: "빵", OTHER: "기타",
});
export const TASTING_KINDS = Object.keys(tastingKindLabel) as TastingKind[];
/** 술 종류(성인 확인한 사람만 기록) */
export const ALCOHOL_TASTING_KINDS: TastingKind[] = ["MAKGEOLLI", "YAKJU", "FRUIT_WINE", "WINE", "BEER", "CIDER", "MEAD"];
export const tastingScoreLabel = localized({ sweet: "단맛", sour: "신맛", body: "무게감", fizz: "탄산", aroma: "향" } as const);
export const SCORE_KEYS = Object.keys(tastingScoreLabel) as (keyof typeof tastingScoreLabel)[];

export const liveStatusLabel: Record<LiveSession["status"], string> = localized({ SCHEDULED: "예정", LIVE: "방송 중", ENDED: "끝남", CANCELED: "취소됨" });
export const liveAccessLabel: Record<LiveSession["access"], string> = localized({
  FREE: "무료", PURCHASED: "구매함", MASTER: "마스터 패스로 무료", CLASS_OWNER: "클래스 구매자 무료", CREATOR: "내 라이브", LOCKED: "결제 필요",
});
export const testerCampaignStatusLabel: Record<TesterCampaignStatus, string> = localized({ RECRUITING: "모집 중", SELECTED: "선정 끝", REVIEWING: "리뷰 기간", ENDED: "끝남" });
export const testerAppStatusLabel: Record<TesterApplication["status"], string> = localized({
  APPLIED: "지원했어요", SELECTED: "선정됐어요", NOT_SELECTED: "이번엔 선정되지 않았어요", REVIEWED: "리뷰 완료",
});
export const styleCheckLabel = localized({ IN: "범위 안", LOW: "낮음", HIGH: "높음" } as const);

/** 술 배치 종류(레시피 공유·복사·술 스타일은 성인만) */
export const ALCOHOL_BATCH_KINDS: BatchKind[] = ["MAKGEOLLI", "YAKJU", "WINE", "MEAD", "CIDER", "BEER"];

/** 라이브 가격: 0원이면 무료, 마스터 포함이면 함께 적는다. */
export function livePriceText(l: LiveSession): string {
  if (l.priceKrw <= 0) return t("무료");
  return `${won(l.priceKrw)}${l.includedInMaster ? t(" · 마스터 패스 무료") : ""}`;
}
/** 입장 버튼이 열리는 때: 시작 10분 전부터 끝날 때까지 */
export function joinWindow(l: LiveSession, now: number) {
  const start = new Date(l.startsAt).getTime();
  const opens = start - 10 * 60_000;
  const ends = start + l.minutes * 60_000;
  return { start, opens, ends, open: now >= opens && now < ends && (l.status === "SCHEDULED" || l.status === "LIVE") };
}

/** 남은 시간 "2일 3시간 남음" / "12:30 남음" */
export function remainText(ms: number): string {
  if (ms <= 0) return t("곧 시작");
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  if (d > 0) return t("{d}일 {h}시간 남음", { d, h });
  if (h > 0) return t("{h}시간 {m}분 남음", { h, m });
  return t("{time} 남음", { time: `${m}:${String(r).padStart(2, "0")}` });
}
/** 1초(또는 주어진 간격)마다 바뀌는 지금 시각 */
export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

// ───────── v4 알림 종류 → 이름 · 링크 없을 때 갈 곳 ─────────
export type V4NotificationType = Extract<
  NotificationType,
  | "LIVE_STARTING" | "LIVE_CANCELED" | "LIVE_REPLAY" | "COUPON_EXPIRING" | "SPONSOR_APPLICATION" | "SPONSOR_STATUS"
  | "TESTER_APPLICATION" | "TESTER_SELECTED" | "PRODUCT_REVIEWED" | "MAGAZINE_ISSUE" | "INVENTORY_LOW" | "INVENTORY_EXPIRING" | "BREW_RECIPE_CLONED"
>;
export const v4NotificationLabel: Record<V4NotificationType, string> = localized({
  LIVE_STARTING: "라이브가 곧 시작해요", LIVE_CANCELED: "라이브 취소", LIVE_REPLAY: "라이브 다시 보기",
  COUPON_EXPIRING: "쿠폰 기한이 곧 끝나요", SPONSOR_APPLICATION: "협찬 지원", SPONSOR_STATUS: "협찬 진행 상황",
  TESTER_APPLICATION: "체험단 지원", TESTER_SELECTED: "체험단 선정", PRODUCT_REVIEWED: "새 상품 리뷰",
  MAGAZINE_ISSUE: "새 매거진", INVENTORY_LOW: "재고 부족", INVENTORY_EXPIRING: "기한 임박", BREW_RECIPE_CLONED: "내 양조 레시피 복사",
});
/** 링크가 없을 때 갈 곳(앱 경로). 사업자·크리에이터 일(협찬·체험단 지원 접수·상품 리뷰)은 앱에 화면이 없어 null. */
export const v4NotificationFallback: Record<V4NotificationType, string | null> = {
  LIVE_STARTING: "/me/lives", LIVE_CANCELED: "/me/lives", LIVE_REPLAY: "/lives", COUPON_EXPIRING: "/me/coupons",
  SPONSOR_APPLICATION: null, SPONSOR_STATUS: null, TESTER_APPLICATION: null, TESTER_SELECTED: "/me/testers",
  PRODUCT_REVIEWED: null, MAGAZINE_ISSUE: "/magazine", INVENTORY_LOW: "/kitchen/inventory", INVENTORY_EXPIRING: "/kitchen/inventory",
  BREW_RECIPE_CLONED: "/brew-recipes",
};
export const isV4Notification = (n: NotificationType): n is V4NotificationType => n in v4NotificationLabel;

// ───────── 상품 잠깐 기억(상품 화면으로 넘길 때) ─────────
const productMemo = new Map<number, Product>();
export const rememberProduct = (p: Product) => productMemo.set(p.id, p);
export const recalledProduct = (id: number) => productMemo.get(id);

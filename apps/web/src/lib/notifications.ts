"use client";

import { useEffect, useState } from "react";
import { api } from "./api";
import type { NotificationType } from "@sotdam/shared";
import { localized } from "@sotdam/shared";

const EVENT = "sotdam-notifications";

/** 알림을 읽었을 때 종 숫자를 다시 받게 알린다. */
export function notifyUnreadChanged() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(EVENT));
}

/** 안 읽은 알림 수. 로그인했을 때만, 1분마다·창으로 돌아올 때·읽었을 때 다시 받는다. 서버가 아직 없으면 0. */
export function useUnreadCount(enabled: boolean): number {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!enabled) { setCount(0); return; }
    let alive = true;
    const load = () => { api.notifications.unread().then((r) => { if (alive) setCount(r?.count ?? 0); }, () => undefined); };
    load();
    const iv = setInterval(() => { if (document.visibilityState === "visible") load(); }, 60_000);
    const onVis = () => { if (document.visibilityState === "visible") load(); };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener(EVENT, load);
    return () => { alive = false; clearInterval(iv); document.removeEventListener("visibilitychange", onVis); window.removeEventListener(EVENT, load); };
  }, [enabled]);
  return count;
}

// ───────── v4 알림 종류 → 이름·아이콘·갈 곳 ─────────

type V4Type = Extract<NotificationType,
  "LIVE_STARTING" | "LIVE_CANCELED" | "LIVE_REPLAY" | "COUPON_EXPIRING" | "SPONSOR_APPLICATION" | "SPONSOR_STATUS"
  | "TESTER_APPLICATION" | "TESTER_SELECTED" | "PRODUCT_REVIEWED" | "MAGAZINE_ISSUE" | "INVENTORY_LOW" | "INVENTORY_EXPIRING" | "BREW_RECIPE_CLONED">;

/** 사람이 읽는 알림 종류 이름 */
export const v4NotificationLabel: Record<V4Type, string> = localized({
  LIVE_STARTING: "라이브가 곧 시작해요", LIVE_CANCELED: "라이브 취소", LIVE_REPLAY: "라이브 다시 보기",
  COUPON_EXPIRING: "쿠폰 기한이 곧 끝나요", SPONSOR_APPLICATION: "협찬 지원", SPONSOR_STATUS: "협찬 진행 상황",
  TESTER_APPLICATION: "체험단 지원", TESTER_SELECTED: "체험단 선정", PRODUCT_REVIEWED: "새 상품 리뷰",
  MAGAZINE_ISSUE: "새 매거진", INVENTORY_LOW: "재고 부족", INVENTORY_EXPIRING: "유통기한 임박", BREW_RECIPE_CLONED: "내 양조 레시피 복사",
});
export const v4NotificationEmoji: Record<V4Type, string> = {
  LIVE_STARTING: "📺", LIVE_CANCELED: "📺", LIVE_REPLAY: "🔁", COUPON_EXPIRING: "🎟️", SPONSOR_APPLICATION: "🤝", SPONSOR_STATUS: "🤝",
  TESTER_APPLICATION: "📮", TESTER_SELECTED: "🎉", PRODUCT_REVIEWED: "⭐", MAGAZINE_ISSUE: "📰", INVENTORY_LOW: "🧂", INVENTORY_EXPIRING: "⏳", BREW_RECIPE_CLONED: "📚",
};
/** 링크가 없을 때 갈 곳. 사업자·크리에이터 일(협찬·체험단 지원 접수·상품 리뷰)은 스튜디오(콘솔)로. */
export const v4NotificationLink: Record<V4Type, string> = {
  LIVE_STARTING: "/me/lives", LIVE_CANCELED: "/me/lives", LIVE_REPLAY: "/lives", COUPON_EXPIRING: "/me/coupons",
  SPONSOR_APPLICATION: "/studio", SPONSOR_STATUS: "/studio", TESTER_APPLICATION: "/studio", TESTER_SELECTED: "/me/testers",
  PRODUCT_REVIEWED: "/studio", MAGAZINE_ISSUE: "/magazine", INVENTORY_LOW: "/kitchen/inventory", INVENTORY_EXPIRING: "/kitchen/inventory",
  BREW_RECIPE_CLONED: "/brew-recipes",
};

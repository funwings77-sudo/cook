import type { AdSlot, RecipeCard } from "@sotdam/shared";
import { t } from "@sotdam/shared";

export type FeedItem = RecipeCard | AdSlot;
export const isAd = (x: FeedItem): x is AdSlot => (x as AdSlot).kind === "AD";

/** 성인 미인증이면 술 레시피는 목록에서도 숨긴다(서버도 거르지만 한 번 더). */
export function visibleCards<T extends FeedItem>(items: T[], adult: boolean, paid: boolean): T[] {
  const out: T[] = [];
  let sinceAd = 6; // 광고는 카드 6장당 최대 1개
  for (const it of items) {
    if (isAd(it)) {
      if (paid || sinceAd < 6) continue;
      sinceAd = 0;
      out.push(it);
      continue;
    }
    if (it.adultOnly && !adult) continue;
    sinceAd++;
    out.push(it);
  }
  return out;
}

/** 광고 하나를 6장 묶음 안 4번째 자리에 넣는다(FREE·비로그인만). */
export function withAd(cards: RecipeCard[], ad: AdSlot | null | undefined, paid: boolean): FeedItem[] {
  if (!ad || paid || cards.length < 3) return cards;
  const at = Math.min(3, cards.length);
  return [...cards.slice(0, at), ad, ...cards.slice(at)];
}

export function minutesLabel(m: number) {
  if (m >= 60 * 24) return t("{n}일", { n: Math.round(m / (60 * 24)) });
  if (m >= 60) return m % 60 ? t("{h}시간 {m}분", { h: Math.floor(m / 60), m: m % 60 }) : t("{h}시간", { h: m / 60 });
  return t("{m}분", { m });
}

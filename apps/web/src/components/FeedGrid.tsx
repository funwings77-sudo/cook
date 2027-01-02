"use client";

import { useRouter } from "next/navigation";
import type { AdSlot, RecipeCard } from "@sotdam/shared";
import { api } from "@/lib/api";
import { showsAds, useAuth } from "@/lib/auth";
import { AdCardView, AdRowView, RecipeCardView, RecipeRowView, isAd } from "./RecipeCard";

/**
 * 레시피 카드 격자 또는 목록 줄(layout="list", DESIGN §14.2). 광고는 FREE·비로그인에게만, 카드 6장당 최대 1개.
 */
export function FeedGrid({ items, q, layout = "grid" }: { items: (RecipeCard | AdSlot)[]; q?: string; layout?: "grid" | "list" }) {
  const { user } = useAuth();
  const router = useRouter();
  const allowAds = showsAds(user);

  const shown: (RecipeCard | AdSlot)[] = [];
  let lastAdAt = -Infinity;
  items.forEach((it) => {
    if (isAd(it)) {
      if (!allowAds || shown.length - lastAdAt < 6) return;
      lastAdAt = shown.length;
    }
    shown.push(it);
  });

  function onAdClick(ad: AdSlot) {
    void api.ads.click(ad.impressionId).catch(() => undefined);
    if (ad.landingRecipeId) router.push(`/recipes/${ad.landingRecipeId}`);
    else if (ad.landingProductId) router.push(`/shop#product-${ad.landingProductId}`);
  }

  if (layout === "list") {
    return (
      <ul className="divide-line divide-y">
        {shown.map((it) => <li key={isAd(it) ? `ad-${it.impressionId}` : it.id}>
          {isAd(it) ? <AdRowView ad={it} onClick={onAdClick} /> : <RecipeRowView r={it} q={q} />}
        </li>)}
      </ul>
    );
  }
  return (
    <div className="grid grid-cols-2 gap-x-2 gap-y-2.5">
      {shown.map((it) => isAd(it)
        ? <AdCardView key={`ad-${it.impressionId}`} ad={it} onClick={onAdClick} />
        : <RecipeCardView key={it.id} r={it} q={q} />)}
    </div>
  );
}

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { AdSlot, RecipeCard as Card } from "@sotdam/shared";
import { won } from "@sotdam/shared";
import { Cover } from "./Cover";
import { country, flag, level, minutesText } from "@/lib/format";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { readSavedIds, writeSavedIds } from "@/lib/storage";
import { HeartIcon, LockIcon, ShieldIcon, StarIcon } from "./Icons";
import { TimePill } from "./ui";
import { CostText, DietBadges } from "./v3ui";
import { SponsorBadge } from "./v4ui";

export function highlight(text: string, q?: string): React.ReactNode {
  if (!q) return text;
  const k = q.trim();
  if (!k) return text;
  const i = text.indexOf(k);
  if (i >= 0) return <>{text.slice(0, i)}<mark className="rounded bg-tile-butter px-0.5 text-fg">{text.slice(i, i + k.length)}</mark>{text.slice(i + k.length)}</>;
  // 초성 검색: 글자마다 초성을 맞춰 연속 구간을 찾는다.
  if (/^[ㄱ-ㅎ]+$/.test(k)) {
    const CHO = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
    const chars = [...text];
    const cho = chars.map((ch) => { const c = ch.charCodeAt(0) - 0xac00; return c >= 0 && c < 11172 ? CHO[Math.floor(c / 588)] : ch; });
    for (let s = 0; s + k.length <= cho.length; s++) {
      if (cho.slice(s, s + k.length).join("") === k) {
        return <>{chars.slice(0, s).join("")}<mark className="rounded bg-tile-butter px-0.5 text-fg">{chars.slice(s, s + k.length).join("")}</mark>{chars.slice(s + k.length).join("")}</>;
      }
    }
  }
  return text;
}

/** 카드 위 원형 하트(저장). 로그인 안 했으면 로그인 화면으로. 카드 링크와 겹치지 않게 형제 요소로 둔다. */
export function SaveHeart({ r, className = "" }: { r: Card; className?: string }) {
  const { user } = useAuth();
  const router = useRouter();
  const [saved, setSaved] = useState(false);
  useEffect(() => setSaved(readSavedIds().includes(r.id)), [r.id]);
  async function toggle() {
    if (!user) { router.push(`/login?next=/recipes/${r.slug}`); return; }
    const next = !saved;
    setSaved(next);
    try {
      if (next) await api.recipes.save(r.id); else await api.recipes.unsave(r.id);
      const ids = readSavedIds().filter((x) => x !== r.id);
      writeSavedIds(next ? [...ids, r.id] : ids);
    } catch { setSaved(!next); }
  }
  return (
    <button type="button" onClick={toggle} aria-pressed={saved} aria-label={saved ? `${r.title} 저장 빼기` : `${r.title} 저장하기`}
      className={`glass flex h-12 w-12 items-center justify-center rounded-full text-fg ${className}`}>
      <HeartIcon size={20} filled={saved} />
    </button>
  );
}

function AccessBadge({ r }: { r: Card }) {
  if (r.access === "FREE") return null;
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-black/65 px-2.5 py-1 text-[12px] font-bold text-white">
      <LockIcon size={13} /> {r.access === "PAID" && r.priceKrw ? won(r.priceKrw) : "구독"}
    </span>
  );
}

/**
 * 격자 레시피 카드(DESIGN §10.4): 유리 카드 · 왼쪽 위 이름 두 줄 · 오른쪽 위 원형 하트 ·
 * 가운데 사진 · 아래 흰 정보 판(한 줄 설명 굵게 + 시간). 잠금·협찬 배지는 사진 위 왼쪽 아래.
 */
export function RecipeCardView({ r, q }: { r: Card; q?: string }) {
  const hasExtra = r.haveCount !== undefined || r.costPerServingKrw !== undefined || (r.cookPhotoCount ?? 0) > 0 || (r.diets?.length ?? 0) > 0;
  return (
    <div className="glass relative rounded-[28px] p-2 shadow-soft">
      <Link href={`/recipes/${r.slug}`} className="block">
        <h3 className="line-clamp-2 min-h-[3rem] pl-2 pr-12 pt-1 text-[16px] font-bold leading-[1.5rem] tracking-[-0.01em]">{highlight(r.title, q)}</h3>
        <div className="relative mt-2 aspect-[4/3] overflow-hidden rounded-[22px]">
          <Cover src={r.coverUrl} alt={r.title} category={r.category} />
          {(r.access !== "FREE" || r.sponsor) && (
            <div className="absolute bottom-2 left-2 flex flex-col items-start gap-1">
              <AccessBadge r={r} />
              {r.sponsor && <SponsorBadge sponsor={r.sponsor} overlay />}
            </div>
          )}
        </div>
        <div className="mt-2 rounded-[20px] bg-glass-strong px-3 py-2">
          <p className="truncate text-[14px] font-bold">
            <span aria-hidden>{flag(r.country)}</span> {country(r.country)} · {level(r.level)}
            {r.verified && <span className="ml-1 inline-flex items-center align-[-2px]" aria-label="전문가 검수"><ShieldIcon size={14} /></span>}
          </p>
          <p className="truncate text-[12px] text-muted">{minutesText(r.minutes)}{r.region ? ` · ${r.region}` : ""}{r.rating > 0 ? ` · ★ ${r.rating.toFixed(1)}` : ""}</p>
          {hasExtra && (
            <div className="mt-1 space-y-0.5 text-[12px]">
              {r.haveCount !== undefined && <p className="font-semibold text-olive dark:text-ok">{r.totalIngredients}개 중 {r.haveCount}개 있어요</p>}
              {(r.costPerServingKrw !== undefined || (r.cookPhotoCount ?? 0) > 0) && (
                <p className="flex flex-wrap items-center gap-x-2 text-muted">
                  <CostText krw={r.costPerServingKrw} />
                  {(r.cookPhotoCount ?? 0) > 0 && <span>인증 {r.cookPhotoCount}</span>}
                </p>
              )}
              <DietBadges diets={r.diets} max={2} />
            </div>
          )}
        </div>
      </Link>
      <SaveHeart r={r} className="absolute right-2 top-2" />
    </div>
  );
}

/**
 * 큰 레시피 카드(홈 인기): 세로 사진 카드. 왼쪽 위 sage 시간 알약, 오른쪽 위 흰 알약(별점·인증 수),
 * 아래 안쪽 흰 정보 판(이름 + 별점 작은 알약). 가로 스냅 캐러셀 안에서 쓴다.
 */
export function RecipeHeroCard({ r, className = "" }: { r: Card; className?: string }) {
  const count = r.cookPhotoCount ?? 0;
  return (
    <Link href={`/recipes/${r.slug}`} className={`relative block aspect-[4/5] shrink-0 snap-center overflow-hidden rounded-[28px] border-4 border-white/60 shadow-soft dark:border-white/10 ${className}`}>
      <Cover src={r.coverUrl} alt={r.title} category={r.category} iconSize={64} />
      <div className="absolute inset-x-3 top-3 flex items-start justify-between gap-2">
        <TimePill minutes={r.minutes} />
        {(r.rating > 0 || count > 0) && (
          <span className="inline-flex min-h-9 items-center gap-1 rounded-full bg-white/95 px-3 text-[13px] font-bold text-ink">
            {r.rating > 0 ? <><StarIcon size={14} filled className="text-saffron" /> {r.rating.toFixed(1)}</> : <>📷 {count}</>}
          </span>
        )}
      </div>
      <div className="absolute inset-x-3 bottom-3 rounded-[22px] bg-white/95 p-4 text-ink">
        <p className="line-clamp-2 text-[17px] font-bold leading-snug">{r.title}</p>
        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[12px] font-semibold">
          <span className="inline-flex items-center gap-1 rounded-full border border-black/10 px-2 py-0.5"><span aria-hidden>{flag(r.country)}</span> {country(r.country)}</span>
          <span className="rounded-full border border-black/10 px-2 py-0.5">{level(r.level)}</span>
          {r.access !== "FREE" && <span className="inline-flex items-center gap-1 rounded-full bg-black/80 px-2 py-0.5 text-white"><LockIcon size={12} /> {r.access === "PAID" && r.priceKrw ? won(r.priceKrw) : "구독"}</span>}
          {r.sponsor && <span className="rounded-full border border-black/10 px-2 py-0.5">{r.sponsor.label ?? "광고"} · {r.sponsor.brand} 협찬</span>}
        </div>
      </div>
    </Link>
  );
}

export function isAd(x: Card | AdSlot): x is AdSlot { return (x as AdSlot).kind === "AD"; }

/** 피드에 섞이는 광고 카드 — 격자 카드와 같은 모양, 항상 '광고' 표기. */
export function AdCardView({ ad, onClick }: { ad: AdSlot; onClick: (ad: AdSlot) => void }) {
  return (
    <button type="button" onClick={() => onClick(ad)} className="glass block w-full rounded-[28px] p-2 text-left shadow-soft">
      <span className="line-clamp-2 block min-h-[3rem] px-2 pt-1 text-[16px] font-bold leading-[1.5rem]">{ad.title}</span>
      <span className="relative mt-2 block aspect-[4/3] overflow-hidden rounded-[22px]">
        <Cover src={ad.imageUrl} alt={ad.title} />
        <span className="absolute bottom-2 left-2 rounded-full bg-white/95 px-2.5 py-1 text-[12px] font-bold text-ink">{ad.label ?? "광고"}</span>
      </span>
      <span className="mt-2 block rounded-[20px] bg-glass-strong px-3 py-2">
        <span className="block truncate text-[14px] font-bold">광고</span>
        <span className="block truncate text-[12px] text-muted">{ad.advertiser}</span>
      </span>
    </button>
  );
}

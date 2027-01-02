"use client";

import Link from "next/link";
import type { AdSlot, RecipeCard as Card } from "@sotdam/shared";
import { serverWord, won, t } from "@sotdam/shared";
import { Cover } from "./Cover";
import { country, level, minutesText } from "@/lib/format";
import { api } from "@/lib/api";
import { askLogin } from "@/lib/askLogin";
import { useAuth } from "@/lib/auth";
import { errorKind } from "@/lib/errors";
import { markSaved, useSavedState } from "@/lib/saved";
import { HeartIcon, ShieldIcon } from "./Icons";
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

/** 사진이 있는 레시피만(홈 대표·인기 줄 앞쪽에는 사진 없는 레시피를 쓰지 않는다, DESIGN §11.2) */
export const hasPhoto = (r: { coverUrl?: string | null }) => !!r.coverUrl && r.coverUrl.trim().length > 0;

/** 카드 한 줄 소개: 서버가 summary를 주면 그것, 없으면 나라 · 난이도 · 재료비 */
export function oneLine(r: Card): string {
  const s = (r as Card & { summary?: string }).summary;
  if (s && s.trim()) return s.trim();
  return [country(r.country), level(r.level), r.costPerServingKrw ? t("1인분 {price}", { price: won(r.costPerServingKrw) }) : null, r.region].filter(Boolean).join(", ");
}

/** 카드 위 원형 하트(저장). 로그인 안 했으면 로그인 화면으로. 카드 링크와 겹치지 않게 형제 요소로 둔다. */
/** 저장 상태 + 켜고 끄기(로그인 안 했으면 로그인 화면으로) */
export function useSaved(r: { id: number; slug: string }) {
  const { user, ready } = useAuth();
  const [saved, setSaved] = useSavedState(r.id);
  async function toggle() {
    if (!ready) return;
    if (!user) { askLogin(); return; }
    const next = !saved;
    setSaved(next);
    try {
      if (next) await api.recipes.save(r.id); else await api.recipes.unsave(r.id);
      markSaved(r.id, next);
    } catch (e) { setSaved(!next); if (errorKind(e) === "unauthorized") askLogin(); }
  }
  return { saved, toggle };
}

/** 주황 테두리 알약 "♥ 저장"(저장되면 채움) — 홈 '오늘의 추천' 카드 */
export function SavePill({ r }: { r: Card }) {
  const { saved, toggle } = useSaved(r);
  return (
    <button type="button" onClick={toggle} aria-pressed={saved} aria-label={saved ? t("{title} 저장 빼기", { title: r.title }) : t("{title} 저장하기", { title: r.title })}
      className="group flex min-h-12 shrink-0 items-center">
      <span className={`sd-press-inner inline-flex h-[42px] items-center gap-1.5 rounded-[14px] border border-line px-[15px] text-[14px] font-semibold ${saved ? "bg-sd-brand-weak" : ""}`}>
        <HeartIcon size={15} filled={saved} /> {saved ? t("저장됨") : t("저장")}
      </span>
    </button>
  );
}

export function SaveHeart({ r, className = "", small }: { r: Card; className?: string; small?: boolean }) {
  const { saved, toggle } = useSaved(r);
  return (
    <button type="button" onClick={toggle} aria-pressed={saved} aria-label={saved ? t("{title} 저장 빼기", { title: r.title }) : t("{title} 저장하기", { title: r.title })}
      className={small ? `sd-press-icon flex h-11 w-11 items-center justify-center ${className}` : `sd-press-icon on-photo flex h-11 w-11 items-center justify-center rounded-[14px] ${className}`}>
      {small
        ? <span className={`photo-heart ${saved ? "is-on" : ""}`}><HeartIcon size={17} filled={saved} /></span>
        : <HeartIcon size={21} filled={saved} />}
    </button>
  );
}

function AccessBadge({ r }: { r: Card }) {
  if (r.access === "FREE") return null;
  return (
    <span className="photo-tag">
      {r.access === "PAID" && r.priceKrw ? won(r.priceKrw) : t("구독")}
    </span>
  );
}

/** "4.6점, 25분" 한 줄 */
export function RateTime({ rating, minutes, className = "" }: { rating?: number; minutes: number; className?: string }) {
  return (
    <p className={`text-[14px] leading-5 text-muted ${className}`}>
      {rating !== undefined && rating > 0 ? `${t("{n}점", { n: rating.toFixed(1) })}, ` : ""}{minutesText(minutes)}
    </p>
  );
}

/**
 * 격자 레시피 카드(DESIGN §28): 가는 선 카드(모서리 20) 안 사진(높이 112, 모서리 15) → 이름 → 별점 · 시간 → 값 → 식단.
 * 저장 하트는 사진 오른쪽 위 흰 원, 잠금 · 협찬 이름표는 왼쪽 위.
 */
export function RecipeCardView({ r, q }: { r: Card; q?: string }) {
  return (
    <div className="relative h-full min-w-0">
      <Link href={`/recipes/${r.slug}`} className="sd-press block h-full rounded-[20px] border border-line p-1.5 pb-[13px]">
        <div className="relative h-28 overflow-hidden rounded-[15px]">
          <Cover src={r.coverUrl} alt="" category={r.category} dish={r} iconSize={34} />
          <div className="absolute left-2 top-2 flex flex-col items-start gap-1">
            <AccessBadge r={r} />
            {r.sponsor && <SponsorBadge sponsor={r.sponsor} overlay />}
          </div>
        </div>
        <div className="px-1.5 pt-2.5">
          <h3 className="line-clamp-2 text-[16px] font-semibold leading-[21px] tracking-[-0.5px]">
            {highlight(r.title, q)}
            {r.verified && <>{"\u2060"}<span className="ml-1 inline-flex items-center align-[-2px] text-[#9a6b00]" aria-label={t("전문가 검수")}><ShieldIcon size={14} /></span></>}
          </h3>
          <RateTime rating={r.rating} minutes={r.minutes} className="mt-0.5" />
          {r.costPerServingKrw !== undefined && <p className="text-[14px] leading-5 text-muted"><CostText krw={r.costPerServingKrw} /></p>}
          {r.haveCount !== undefined && <p className="text-[13px] leading-[19px] text-[var(--gold)]">{t("{total}개 중 {have}개 있어요", { total: r.totalIngredients, have: r.haveCount })}</p>}
          <DietBadges diets={r.diets} max={2} />
          {(r.cookPhotoCount ?? 0) > 0 && <p className="text-[13px] leading-[19px] text-muted">{t("인증 {n}", { n: r.cookPhotoCount })}</p>}
        </div>
      </Link>
      <SaveHeart r={r} small className="absolute right-1.5 top-1.5" />
    </div>
  );
}

/**
 * 목록 줄 레시피(DESIGN §14.2): 카드 없이 화면 폭 그대로 — 왼쪽 정사각 사진(108, 모서리 8) / 오른쪽 제목 2줄(보통 굵기)
 * → 나라 · 난이도(옅게) → 시간(굵게, 주황) → 오른쪽 아래 별점·인증 수. 줄 사이는 가는 선(감싸는 목록이 그린다).
 */
export function RecipeRowView({ r, q }: { r: Card; q?: string }) {
  const meta = [country(r.country), level(r.level), r.region].filter(Boolean).join(", ");
  return (
    <div className="relative">
      <Link href={`/recipes/${r.slug}`} className="sd-press flex gap-3.5 py-3.5 pr-11">
        <div className="relative h-[92px] w-[92px] shrink-0 overflow-hidden rounded-[16px]">
          <Cover src={r.coverUrl} alt="" category={r.category} dish={r} />
          {(r.access !== "FREE" || r.sponsor) && (
            <div className="absolute left-1.5 top-1.5 flex flex-col items-start gap-1">
              <AccessBadge r={r} />
              {r.sponsor && <SponsorBadge sponsor={r.sponsor} overlay />}
            </div>
          )}
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          <h3 className="line-clamp-2 text-[16px] font-semibold leading-[22px] tracking-[-0.4px] text-sd-fg">
            {highlight(r.title, q)}
            {r.verified && <span className="ml-1 inline-flex items-center align-[-2px] text-ok-soft" aria-label={t("전문가 검수")}><ShieldIcon size={13} /></span>}
          </h3>
          <p className="truncate text-t3 text-sd-fg-subtle">{meta}</p>
          <RateTime rating={r.rating} minutes={r.minutes} />
          {r.haveCount !== undefined && <p className="mt-0.5 text-t3 font-semibold text-ok-soft">{t("{total}개 중 {have}개 있어요", { total: r.totalIngredients, have: r.haveCount })}</p>}
          <p className="flex flex-wrap items-center gap-x-2 text-t3 text-sd-fg-muted">
            {(r.cookPhotoCount ?? 0) > 0 && <span>{t("인증 {n}", { n: r.cookPhotoCount })}</span>}
            <CostText krw={r.costPerServingKrw} />
          </p>
        </div>
      </Link>
      <SaveHeart r={r} small className="absolute -right-1.5 top-9" />
    </div>
  );
}

/** 목록 줄 광고 — 줄 모양 그대로, 항상 '광고' 표기 */
export function AdRowView({ ad, onClick }: { ad: AdSlot; onClick: (ad: AdSlot) => void }) {
  return (
    <button type="button" onClick={() => onClick(ad)} className="sd-press flex w-full gap-4 py-4 text-left">
      <span className="relative block h-[92px] w-[92px] shrink-0 overflow-hidden rounded-[16px]">
        <Cover src={ad.imageUrl} alt={ad.title} food={false} dish={{ title: ad.title }} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="line-clamp-2 text-t5 font-medium">{ad.title}</span>
        <span className="mt-0.5 truncate text-t3 text-sd-fg-subtle">{ad.label ?? t("광고")}, {serverWord(ad.advertiser)}</span>
      </span>
    </button>
  );
}

export function isAd(x: Card | AdSlot): x is AdSlot { return (x as AdSlot).kind === "AD"; }

/** 피드에 섞이는 광고 카드 — 격자 카드와 같은 모양, 항상 '광고' 표기. */
export function AdCardView({ ad, onClick }: { ad: AdSlot; onClick: (ad: AdSlot) => void }) {
  return (
    <button type="button" onClick={() => onClick(ad)} className="card sd-press block h-full w-full overflow-hidden p-1.5 pb-[13px] text-left">
      <span className="relative block h-28 overflow-hidden rounded-[15px]">
        <Cover src={ad.imageUrl} alt={ad.title} food={false} dish={{ title: ad.title }} />
        <span className="photo-tag absolute left-2 top-2">{ad.label ?? t("광고")}</span>
      </span>
      <span className="block px-1.5 pt-2.5">
        <span className="block truncate text-[15px] font-bold leading-snug">{ad.title}</span>
        <span className="mt-1 block truncate text-[13px] text-muted">{t("광고")}, {serverWord(ad.advertiser)}</span>
      </span>
    </button>
  );
}

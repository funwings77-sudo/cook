import Link from "next/link";
import type { AdSlot, RecipeCard as Card } from "@sotdam/shared";
import { won } from "@sotdam/shared";
import { Cover } from "./Cover";
import { flag, level, minutesText } from "@/lib/format";
import { LockIcon, ShieldIcon } from "./Icons";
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

export function RecipeCardView({ r, q }: { r: Card; q?: string }) {
  return (
    <Link href={`/recipes/${r.slug}`} className="group block">
      <div className="relative aspect-[4/5] overflow-hidden rounded-[22px]">
        <Cover src={r.coverUrl} alt={r.title} category={r.category} />
        {r.access !== "FREE" && (
          <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-[20px] bg-black/60 px-2.5 py-1 text-[12px] font-bold text-white">
            <LockIcon size={13} /> {r.access === "PAID" && r.priceKrw ? won(r.priceKrw) : "구독"}
          </span>
        )}
        {r.sponsor && <SponsorBadge sponsor={r.sponsor} overlay className="absolute bottom-2 left-2" />}
      </div>
      <h3 className="mt-2 line-clamp-2 font-serif text-[16px] font-bold leading-snug">{highlight(r.title, q)}</h3>
      <p className="mt-0.5 text-[13px] text-muted">
        <span aria-hidden>{flag(r.country)}</span> {minutesText(r.minutes)} · {level(r.level)}
        {r.verified && <span className="ml-1 inline-flex items-center gap-0.5 align-middle"><ShieldIcon size={13} /> 검수</span>}
        {r.region && <span className="ml-1">· {r.region}</span>}
      </p>
      {r.haveCount !== undefined && (
        <p className="mt-0.5 text-[13px] font-semibold text-olive dark:text-ok">{r.totalIngredients}개 중 {r.haveCount}개 있어요</p>
      )}
      {(r.costPerServingKrw !== undefined || (r.cookPhotoCount ?? 0) > 0) && (
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[13px] text-muted">
          <CostText krw={r.costPerServingKrw} />
          {(r.cookPhotoCount ?? 0) > 0 && <span>인증 {r.cookPhotoCount}</span>}
        </p>
      )}
      <DietBadges diets={r.diets} max={2} className="mt-1" />
    </Link>
  );
}

export function isAd(x: Card | AdSlot): x is AdSlot { return (x as AdSlot).kind === "AD"; }

/** 피드에 섞이는 광고 카드 — 항상 '광고' 표기. */
export function AdCardView({ ad, onClick }: { ad: AdSlot; onClick: (ad: AdSlot) => void }) {
  return (
    <button type="button" onClick={() => onClick(ad)} className="block w-full text-left">
      <div className="relative aspect-[4/5] overflow-hidden rounded-[22px]">
        <Cover src={ad.imageUrl} alt={ad.title} />
        <span className="absolute left-2 top-2 rounded-[20px] bg-white/90 px-2.5 py-1 text-[12px] font-bold text-ink">{ad.label ?? "광고"}</span>
      </div>
      <h3 className="mt-2 line-clamp-2 text-[16px] font-bold leading-snug">{ad.title}</h3>
      <p className="mt-0.5 text-[13px] text-muted">광고 · {ad.advertiser}</p>
    </button>
  );
}

import Link from "next/link";
import type { RankingEntry } from "@sotdam/shared";
import { Cover } from "./Cover";
import { country, minutesText } from "@/lib/format";
import { CostText } from "./v3ui";
import { SponsorBadge } from "./v4ui";
import { SaveHeart } from "./RecipeCard";
import { t } from "@sotdam/shared";

/** 순위 변화: ▲ 올라감 · ▼ 내려감 · 새로 들어옴 */
export function Delta({ d }: { d: number | null }) {
  if (d === null) return <span className="rounded-[7px] bg-tile-butter px-1.5 text-[13px] leading-5 text-fg">NEW</span>;
  if (d > 0) return <span className="text-[13px] font-semibold text-[var(--gold)]" aria-label={t("{d}계단 올라감", { d })}>▲{d}</span>;
  if (d < 0) return <span className="text-[13px] text-muted" aria-label={t("{d}계단 내려감", { d: -d })}>▼{-d}</span>;
  return <span>{t("그대로")}</span>;
}

/** 순위 줄(DESIGN §28): 순위 숫자 · 사진 · 이름과 한 줄 설명 · 하트. 줄 사이는 가는 선 */
export function RankingList({ items, compact }: { items: RankingEntry[]; compact?: boolean }) {
  return (
    <ol>
      {items.map((e) => (
        <li key={e.recipe.id} className="relative border-b border-line">
          <Link href={`/recipes/${e.recipe.slug}`} className="sd-press flex items-center gap-[13px] py-[11px] pr-11">
            <span className={`w-[22px] shrink-0 text-center text-[18px] font-semibold ${e.rank <= 3 ? "" : "text-muted"}`}>{e.rank}</span>
            <span className="h-[58px] w-[58px] shrink-0 overflow-hidden rounded-[15px]"><Cover src={e.recipe.coverUrl} alt="" category={e.recipe.category} iconSize={24} /></span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[16px] font-semibold leading-[22px]">{e.recipe.title}</span>
              <span className="flex flex-wrap items-center gap-x-1.5 text-[14px] leading-5 text-muted">
                <span>{compact ? `${country(e.recipe.country)}, ` : ""}{minutesText(e.recipe.minutes)}{!compact && e.recipe.costPerServingKrw !== undefined && e.recipe.costPerServingKrw !== null ? "," : ""}</span>
                {!compact && <CostText krw={e.recipe.costPerServingKrw} />}
                <Delta d={e.delta} />
                {e.recipe.sponsor && <SponsorBadge sponsor={e.recipe.sponsor} />}
              </span>
            </span>
          </Link>
          <SaveHeart r={e.recipe} small className="absolute -right-2 top-1/2 -translate-y-1/2" />
        </li>
      ))}
    </ol>
  );
}

import Link from "next/link";
import type { RankingEntry } from "@sotdam/shared";
import { Cover } from "./Cover";
import { flag, minutesText } from "@/lib/format";
import { CostText } from "./v3ui";
import { SponsorBadge } from "./v4ui";
import { t } from "@sotdam/shared";

/** 순위 변화: ▲ 올라감(olive) · ▼ 내려감(회색) · 새로 들어옴 */
export function Delta({ d }: { d: number | null }) {
  if (d === null) return <span className="rounded-full bg-tile-butter px-2 text-[12px] font-bold leading-5">NEW</span>;
  if (d > 0) return <span className="text-[13px] font-bold text-olive dark:text-ok" aria-label={t("{d}계단 올라감", { d })}>▲{d}</span>;
  if (d < 0) return <span className="text-[13px] font-bold text-muted" aria-label={t("{d}계단 내려감", { d: -d })}>▼{-d}</span>;
  return <span className="text-[13px] text-muted" aria-label={t("그대로")}>–</span>;
}

export function RankingList({ items, compact }: { items: RankingEntry[]; compact?: boolean }) {
  return (
    <ol className="divide-y divide-line rounded-[18px] glass">
      {items.map((e) => (
        <li key={e.recipe.id}>
          <Link href={`/recipes/${e.recipe.slug}`} className="flex min-h-16 items-center gap-3 px-4 py-3">
            <span className={`w-7 shrink-0 text-center font-extrabold ${e.rank <= 3 ? "text-[20px]" : "text-[17px] text-muted"}`}>{e.rank}</span>
            {!compact && <span className="h-14 w-14 shrink-0 overflow-hidden rounded-[14px]"><Cover src={e.recipe.coverUrl} alt="" category={e.recipe.category} iconSize={20} /></span>}
            <span className="min-w-0 flex-1">
              <span className="block truncate font-serif font-bold">{e.recipe.title}</span>
              <span className="flex flex-wrap items-center gap-x-2 text-[13px] text-muted">
                <span><span aria-hidden>{flag(e.recipe.country)}</span> {minutesText(e.recipe.minutes)}</span>
                {!compact && <CostText krw={e.recipe.costPerServingKrw} />}
                {e.recipe.sponsor && <SponsorBadge sponsor={e.recipe.sponsor} />}
              </span>
            </span>
            <Delta d={e.delta} />
          </Link>
        </li>
      ))}
    </ol>
  );
}

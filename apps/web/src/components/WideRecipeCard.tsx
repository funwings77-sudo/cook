"use client";

import Link from "next/link";
import type { RecipeCard } from "@sotdam/shared";
import { t } from "@sotdam/shared";
import { country, level, minutesText } from "@/lib/format";
import { Cover } from "./Cover";
import { ClockIcon, HeartIcon } from "./Icons";
import { useSaved } from "./RecipeCard";
import { SponsorBadge } from "./v4ui";

/**
 * 넓은 레시피 카드(DESIGN §28): 옆으로 미는 줄에 놓는 272 너비 카드 — 사진(높이 176, 모서리 20) 아래 이름과 한 줄 설명.
 * 사진 위에는 왼쪽 위 시간 · 유료 이름표와 오른쪽 위 하트(저장)만.
 * 하트는 카드 링크와 겹치지 않게 형제 요소로 둔다.
 */
export function WideRecipeCard({ r, eager, label }: { r: RecipeCard; eager?: boolean; label?: string }) {
  const { saved, toggle } = useSaved(r);
  return (
    <div className="relative w-[272px] shrink-0 snap-start">
      <Link href={`/recipes/${r.slug}`} className="sd-press block">
        <span className="relative block h-44 overflow-hidden rounded-[20px]">
          <Cover src={r.coverUrl} alt="" category={r.category} iconSize={56} eager={eager} dish={r} />
          <span className="absolute left-3 top-3 flex items-center gap-1.5">
            <span className="photo-tag !h-[30px] !rounded-[10px] !px-[11px]"><ClockIcon size={14} /> {minutesText(r.minutes)}</span>
            {r.access !== "FREE" && <span className="photo-tag !h-[30px] !rounded-[10px] !bg-sd-brand-weak !px-[11px]">{r.access === "PAID" ? t("유료") : t("구독")}</span>}
            {r.sponsor && <SponsorBadge sponsor={r.sponsor} overlay />}
          </span>
        </span>
        <span className="block pt-[11px]">
            <span className="line-clamp-2 block text-[17px] font-semibold leading-[23px] tracking-[-0.5px] text-fg">{r.title}</span>
            <span className="mt-px block truncate text-[14px] leading-5 text-muted">{label ? `${label}, ` : ""}{country(r.country)}, {level(r.level)}</span>
        </span>
      </Link>
      <button type="button" onClick={toggle} aria-pressed={saved}
        aria-label={saved ? t("{title} 저장 빼기", { title: r.title }) : t("{title} 저장하기", { title: r.title })}
        className="sd-press-icon absolute right-2 top-2 flex h-11 w-11 items-center justify-center">
        <span className={`photo-heart ${saved ? "is-on" : ""}`}>
          <HeartIcon size={17} filled={saved} />
        </span>
      </button>
    </div>
  );
}

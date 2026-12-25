"use client";

import Link from "next/link";
import type { RecipeCard } from "@sotdam/shared";
import { t } from "@sotdam/shared";
import { country, flag, level, minutesText } from "@/lib/format";
import { Cover } from "./Cover";
import { ArrowUpRightIcon, ClockIcon, HeartIcon } from "./Icons";
import { useSaved } from "./RecipeCard";
import { SponsorBadge } from "./v4ui";

/**
 * 넓은 레시피 카드(DESIGN §20.3): 음식 사진이 주인공 — 어두운 막 없이 크게(4:3) 보여 주고, 글자는 사진 아래 흰 면에 둔다.
 * 사진 위에는 왼쪽 위 시간 알약과 오른쪽 위 하트(저장)만. 아래 = 머리말 · 제목 · 나라와 난이도, 오른쪽 = 호박 노랑 원 화살표.
 * 하트는 카드 링크와 겹치지 않게 형제 요소로 둔다.
 */
export function WideRecipeCard({ r, eager, label }: { r: RecipeCard; eager?: boolean; label?: string }) {
  const { saved, toggle } = useSaved(r);
  return (
    <div className="relative">
      <Link href={`/recipes/${r.slug}`} className="sd-press block">
        <span className="relative block aspect-[4/3] overflow-hidden rounded-[24px]">
          <Cover src={r.coverUrl} alt="" category={r.category} iconSize={56} eager={eager} dish={r} />
          <span className="absolute left-3 top-3 flex items-center gap-1.5">
            <span className="on-photo inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[14px] font-bold"><ClockIcon size={15} /> {minutesText(r.minutes)}</span>
            {r.access !== "FREE" && <span className="on-photo inline-flex h-8 items-center rounded-full px-3 text-[14px] font-bold">{r.access === "PAID" ? t("유료") : t("구독")}</span>}
            {r.sponsor && <SponsorBadge sponsor={r.sponsor} overlay />}
          </span>
        </span>
        <span className="flex items-center justify-between gap-4 px-1 pb-1 pt-3">
          <span className="min-w-0">
            {label && <span className="mb-0.5 block text-[14px] font-bold text-[var(--gold)]">{label}</span>}
            <span className="dish-title line-clamp-2 block text-[22px] leading-[1.3] text-fg">{r.title}</span>
            <span className="mt-0.5 block truncate text-[15px] text-muted"><span aria-hidden>{flag(r.country)}</span> {country(r.country)} · {level(r.level)}</span>
          </span>
          <span aria-hidden className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-sd-brand-solid text-sd-fg-on-brand"><ArrowUpRightIcon size={20} strokeWidth={2.4} /></span>
        </span>
      </Link>
      <button type="button" onClick={toggle} aria-pressed={saved}
        aria-label={saved ? t("{title} 저장 빼기", { title: r.title }) : t("{title} 저장하기", { title: r.title })}
        className="sd-press-icon absolute right-1.5 top-1.5 flex h-12 w-12 items-center justify-center">
        <span className="on-photo flex h-10 w-10 items-center justify-center rounded-full">
          <HeartIcon size={19} filled={saved} strokeWidth={2.2} className={saved ? "text-star" : ""} />
        </span>
      </button>
    </div>
  );
}

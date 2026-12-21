"use client";

import Link from "next/link";
import type { RecipeCard } from "@sotdam/shared";
import { t } from "@sotdam/shared";
import { minutesText } from "@/lib/format";
import { Cover } from "./Cover";
import { ArrowUpRightIcon, ClockIcon, HeartIcon } from "./Icons";
import { useSaved } from "./RecipeCard";
import { SponsorBadge } from "./v4ui";

/**
 * 넓은 레시피 카드(DESIGN §17.4): 숯색 면(모서리 26, 높이 188) 오른쪽에 음식 사진이 왼쪽으로 스며든다.
 * 왼쪽 위 = 주황 원 하트(저장) + 굵은 제목, 오른쪽 위 = 흰 원 화살표, 왼쪽 아래 = 시간 알약.
 * 하트는 카드 링크와 겹치지 않게 형제 요소로 둔다.
 */
export function WideRecipeCard({ r, eager, label }: { r: RecipeCard; eager?: boolean; label?: string }) {
  const { saved, toggle } = useSaved(r);
  return (
    <div className="relative">
      <Link href={`/recipes/${r.slug}`} className="sd-press relative block h-[188px] overflow-hidden rounded-[26px] bg-[var(--sd-color-bg-layer-floating)]">
        <span className="absolute inset-y-0 right-0 w-[62%]">
          <Cover src={r.coverUrl} alt="" category={r.category} iconSize={40} eager={eager} dish={r} />
        </span>
        {/* 사진이 왼쪽 면으로 스며들게 */}
        <span aria-hidden className="absolute inset-y-0 left-[38%] w-[34%] bg-gradient-to-r from-[var(--sd-color-bg-layer-floating)] to-transparent" />
        <span aria-hidden className="absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-[rgba(31,31,31,0.55)] to-transparent" />
        <span className="absolute left-[68px] right-16 top-[22px] block">
          {label && <span className="mb-0.5 block text-[12px] font-bold text-[var(--gold)]">{label}</span>}
          <span className="line-clamp-2 block text-[18px] font-extrabold leading-[1.3] tracking-[-0.03em] text-white [text-shadow:0_1px_10px_rgba(0,0,0,0.5)]">{r.title}</span>
        </span>
        <span aria-hidden className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#141414]"><ArrowUpRightIcon size={18} strokeWidth={2.2} /></span>
        <span className="absolute bottom-4 left-4 flex items-center gap-2">
          <span className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[rgba(20,20,20,0.72)] px-3 text-[13px] font-semibold text-white backdrop-blur-sm">
            <ClockIcon size={14} /> {minutesText(r.minutes)}
          </span>
          {r.access !== "FREE" && <span className="inline-flex h-8 items-center rounded-full bg-[rgba(20,20,20,0.72)] px-3 text-[12px] font-bold text-white">{r.access === "PAID" ? t("유료") : t("구독")}</span>}
          {r.sponsor && <SponsorBadge sponsor={r.sponsor} overlay />}
        </span>
      </Link>
      <button type="button" onClick={toggle} aria-pressed={saved}
        aria-label={saved ? t("{title} 저장 빼기", { title: r.title }) : t("{title} 저장하기", { title: r.title })}
        className="sd-press-icon absolute left-2.5 top-2.5 flex h-12 w-12 items-center justify-center">
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-sd-brand-solid text-white shadow-[0_4px_12px_rgba(255,106,61,0.4)]">
          <HeartIcon size={17} filled={saved} strokeWidth={2.2} />
        </span>
      </button>
    </div>
  );
}

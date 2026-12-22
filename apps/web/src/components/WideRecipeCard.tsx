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
 * 넓은 레시피 카드(DESIGN §18.4): 사진이 카드 전체를 채우고(모서리 24, 높이 224) 아래쪽 먹색 그라데이션 위에 글자를 올린다.
 * 왼쪽 위 = 시간 알약, 오른쪽 위 = 반투명 원 하트(저장), 아래 = 머리말 · 제목(제목 글꼴) · 이용 방식, 오른쪽 아래 = 호박 노랑 원 화살표.
 * 하트는 카드 링크와 겹치지 않게 형제 요소로 둔다.
 */
export function WideRecipeCard({ r, eager, label }: { r: RecipeCard; eager?: boolean; label?: string }) {
  const { saved, toggle } = useSaved(r);
  return (
    <div className="relative">
      <Link href={`/recipes/${r.slug}`} className="sd-press relative block h-[224px] overflow-hidden rounded-[24px] bg-[var(--sd-color-bg-layer-floating)]">
        <span className="absolute inset-0">
          <Cover src={r.coverUrl} alt="" category={r.category} iconSize={40} eager={eager} dish={r} />
        </span>
        <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-[#120e06] via-[rgba(18,14,6,0.45)] to-transparent" />
        <span className="absolute left-3 top-3 flex items-center gap-1.5">
          <span className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[rgba(18,14,6,0.8)] px-3 text-[12px] font-semibold text-[var(--sd-color-fg-neutral)]">
            <span className="text-[var(--gold)]"><ClockIcon size={13} /></span> {minutesText(r.minutes)}
          </span>
          {r.access !== "FREE" && <span className="inline-flex h-8 items-center rounded-full bg-[rgba(18,14,6,0.8)] px-3 text-[12px] font-bold text-[var(--sd-color-fg-neutral)]">{r.access === "PAID" ? t("유료") : t("구독")}</span>}
          {r.sponsor && <SponsorBadge sponsor={r.sponsor} overlay />}
        </span>
        <span className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 p-5">
          <span className="min-w-0">
            {label && <span className="mb-1 block text-[12px] font-bold text-[var(--gold)]">{label}</span>}
            <span className="dish-title line-clamp-2 block text-[22px] leading-[1.25] text-[var(--sd-color-fg-neutral)] [text-shadow:0_1px_10px_rgba(0,0,0,0.5)]">{r.title}</span>
          </span>
          <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-sd-brand-solid text-sd-fg-on-brand"><ArrowUpRightIcon size={18} strokeWidth={2.2} /></span>
        </span>
      </Link>
      <button type="button" onClick={toggle} aria-pressed={saved}
        aria-label={saved ? t("{title} 저장 빼기", { title: r.title }) : t("{title} 저장하기", { title: r.title })}
        className="sd-press-icon absolute right-1.5 top-1.5 flex h-12 w-12 items-center justify-center">
        <span className={`flex h-10 w-10 items-center justify-center rounded-full bg-[rgba(18,14,6,0.8)] ${saved ? "text-[var(--sd-color-bg-brand-solid)]" : "text-[var(--sd-color-fg-neutral)]"}`}>
          <HeartIcon size={18} filled={saved} strokeWidth={2.2} />
        </span>
      </button>
    </div>
  );
}

"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import type { Category, HomeFeed, RecipeCard } from "@sotdam/shared";
import { nextActionText, t } from "@sotdam/shared";
import { dateText, level, minutesText } from "@/lib/format";
import type { CookProgress } from "@/lib/storage";
import { Cover } from "./Cover";
import { ClockIcon, FilterIcon, PlayIcon, SearchIcon } from "./Icons";
import { MoreLink } from "./ui";
import { Skeleton } from "./states";

/** 홈 머리(DESIGN §29): 크림 바탕 + 손글씨 한 줄 · 명조 큰 제목 · 오른쪽으로 잘리는 그릇 · 검색 · 초록 상자 */
export function HomeHero({ head, children }: { head: ReactNode; children: ReactNode }) {
  const title = t("오늘 뭐 만들어 볼까요?");
  return (
    <div className="home-hero -mx-5 -mt-3 px-5 pb-7 pt-3 overflow-x-clip">
      {head}
      <div className="relative">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/home/bowl.webp" alt="" width={720} height={720} fetchPriority="high" className="home-hero-bowl" />
        <div className="home-hero-text relative w-[53%] pt-7">
          <p className="home-hero-pen">{t("맛있는 하루,")}</p>
          <h1 id="home-title" className={`home-hero-title ${title.length > 18 ? "is-long" : ""}`}>{title}</h1>
          <p className="mt-3 text-[14px] leading-[21px] text-[#4f4a42] [word-break:keep-all]">{t("맛있는 레시피를 골라 한 단계씩 따라 해요.")}</p>
        </div>
        <div className="relative mt-5 flex h-[52px] w-[68%] items-center rounded-full border border-[#ece2d6] bg-[#fffdfa] pl-[18px] pr-1">
          <Link href="/search?focus=1" aria-label={t("레시피 찾기")} className="flex min-h-12 min-w-0 flex-1 items-center gap-2">
            <span className="min-w-0 flex-1 truncate text-[15px] text-muted">{t("레시피·재료 검색")}</span>
            <SearchIcon size={20} className="shrink-0" />
          </Link>
          <Link href="/search?filters=1" aria-label={t("거르기")} className="sd-press-icon flex h-12 w-11 shrink-0 items-center justify-center"><FilterIcon size={18} /></Link>
        </div>
      </div>
      {children}
    </div>
  );
}

/** 초록 상자: 하던 요리가 있으면 이어서 하기, 없으면 오늘의 추천 */
export function HeroCard({ feed, local, featured, loading }: { feed?: HomeFeed; local: CookProgress | null; featured: RecipeCard | null; loading: boolean }) {
  const cc = feed?.continueCooking;
  const batch = feed?.continueBatch;
  let c: { href: string; title: string; sub: ReactNode; cover?: string; category: Category; dish: { title: string | null; category: Category } } | null = null;
  const resume = !!(cc || local || batch);
  if (cc) {
    c = { href: `/recipes/${cc.recipe.slug}/cook`, title: cc.recipe.title, sub: t("{total}단계 중 {done}단계까지 했어요", { total: cc.stepTotal, done: cc.stepDone }), cover: cc.recipe.coverUrl, category: cc.recipe.category, dish: cc.recipe };
  } else if (local) {
    c = { href: `/recipes/${local.slug}/cook`, title: local.title, sub: t("{total}단계 중 {step}단계에서 멈췄어요", { total: local.total, step: local.step + 1 }), cover: local.coverUrl, category: "COOKING", dish: { title: local.title, category: "COOKING" } };
  } else if (batch) {
    c = {
      href: "/kitchen#batches", title: t("{name}, {day}일째", { name: batch.name, day: batch.day }), category: "FERMENTATION", dish: { title: batch.name, category: "FERMENTATION" },
      sub: batch.nextAction ? `${dateText(batch.nextAction.at)}: ${nextActionText(batch.nextAction)}` : t("오늘 상태를 적어 봐요"),
    };
  } else if (featured) {
    c = {
      href: `/recipes/${featured.slug}`, title: featured.title, cover: featured.coverUrl, category: featured.category, dish: featured,
      sub: <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5"><span className="flex items-center gap-1"><ClockIcon size={14} />{minutesText(featured.minutes)}</span><span className="flex items-center gap-1"><LevelBars n={featured.level} />{level(featured.level)}</span></span>,
    };
  }
  if (!c) return loading ? <Skeleton className="mt-6 h-[196px] w-full" /> : null;
  return (
    <section aria-labelledby="home-hero-card" className="relative mt-6 rounded-[24px] bg-[#5f6440] p-3">
      <div className="flex min-h-[52px] items-center justify-between gap-3 pb-2 pl-2 pr-1 text-white">
        <h2 id="home-hero-card" className="text-[18px] font-medium leading-6 tracking-[-0.5px] [word-break:keep-all]">{resume ? t("하던 요리, 이어서 해요") : t("오늘의 추천")}</h2>
        {!resume && <span className="home-hero-more shrink-0"><MoreLink href="/ranking" /></span>}
      </div>
      <Link href={c.href} className="sd-press flex h-[124px] items-stretch overflow-hidden rounded-[20px] bg-[#fbf6ef]">
        <span className="w-[38%] shrink-0 overflow-hidden"><Cover src={c.cover} alt="" category={c.category} iconSize={34} dish={c.dish} eager /></span>
        <span className="flex min-w-0 flex-1 flex-col justify-center gap-1.5 py-3 pl-3.5">
          <span className="line-clamp-2 text-[16px] font-semibold leading-[22px] tracking-[-0.5px] [word-break:keep-all]">{c.title}</span>
          <span className="block text-[13px] leading-[18px] text-[#5d574d]">{c.sub}</span>
        </span>
        <span aria-hidden className="flex w-[62px] shrink-0 items-center justify-center"><span className="flex h-[42px] w-[42px] items-center justify-center rounded-full bg-[#c0532f] pl-0.5 text-white"><PlayIcon size={15} /></span></span>
      </Link>
    </section>
  );
}

/** 난이도 막대 셋 */
function LevelBars({ n }: { n: RecipeCard["level"] }) {
  const on = { EASY: 1, MEDIUM: 2, CHALLENGE: 3 }[n];
  return <span aria-hidden className="flex items-end gap-[2px]">{[6, 9, 12].map((h, i) => <i key={h} style={{ height: h }} className={`w-[3px] rounded-[1px] ${i < on ? "bg-[#5d574d]" : "bg-[#cfc6b8]"}`} />)}</span>;
}

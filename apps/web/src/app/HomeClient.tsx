"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { Category, HomeFeed, Level } from "@sotdam/shared";
import { categoryLabel, levelLabel } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/hooks";
import { latestCookProgress, type CookProgress } from "@/lib/storage";
import { country, dateText, flag } from "@/lib/format";
import { Screen, Chip, SectionTitle } from "@/components/ui";
import { CardGridSkeleton, EmptyState, ErrorState } from "@/components/states";
import { FeedGrid } from "@/components/FeedGrid";
import { ArrowRight, BreadIcon, JarIcon, PotIcon, SearchIcon } from "@/components/Icons";
import { RankingList } from "@/components/RankingList";
import { TeamBanner } from "@/components/TeamBanner";

const COUNTRIES = ["KR", "JP", "IT", "FR", "CN", "TH", "MX", "IN"];
const defaultTiles: HomeFeed["tiles"] = [
  { key: "COOKING", title: categoryLabel.COOKING, subtitle: "나라별 집밥부터 근사한 한 접시까지" },
  { key: "BAKING", title: categoryLabel.BAKING, subtitle: "빵, 쿠키, 케이크" },
  { key: "FERMENTATION", title: categoryLabel.FERMENTATION, subtitle: "김치, 장, 막걸리" },
];

export function HomeClient() {
  const { user, ready } = useAuth();
  const feed = useAsync(() => api.home(), [user?.id], ready);
  const [local, setLocal] = useState<CookProgress | null>(null);
  useEffect(() => setLocal(latestCookProgress()), []);

  const [cat, setCat] = useState<Category | null>(null);
  const [ctry, setCtry] = useState<string | null>(null);
  const [lvl, setLvl] = useState<Level | null>(null);
  const drilled = cat !== null;
  const picks = useAsync(
    () => api.recipes.list({ category: cat ?? undefined, country: ctry ?? undefined, level: lvl ?? undefined, size: 6, sort: "VERIFIED" }),
    [cat, ctry, lvl], drilled,
  );

  const tiles = feed.data?.tiles?.length ? feed.data.tiles : defaultTiles;
  const tile = (k: Category) => tiles.find((t) => t.key === k) ?? defaultTiles.find((t) => t.key === k)!;

  return (
    <Screen>
      <p className="text-[15px] text-muted">{feed.data?.greeting ?? (user ? `${user.displayName}님, 안녕하세요` : "안녕하세요")}</p>
      <h1 id="composer-title" className="mt-1 font-serif text-[28px] font-bold leading-tight tracking-[-0.02em] md:text-[34px]">무엇을 만들까요?</h1>

      <Composer />

      <TeamBanner />
      <ContinueCard feed={feed.data} local={local} />

      {/* 벤토 3칸: 요리(큰 칸) / 빵과 과자 / 발효와 담그기 */}
      <div className="mt-5 grid grid-cols-2 grid-rows-2 gap-3 md:h-72">
        <BentoTile big k="COOKING" t={tile("COOKING")} on={cat === "COOKING"} pick={() => { setCat("COOKING"); setCtry(null); setLvl(null); }} />
        <BentoTile k="BAKING" t={tile("BAKING")} on={cat === "BAKING"} pick={() => { setCat("BAKING"); setCtry(null); setLvl(null); }} />
        <BentoTile k="FERMENTATION" t={tile("FERMENTATION")} on={cat === "FERMENTATION"} pick={() => { setCat("FERMENTATION"); setCtry(null); setLvl(null); }} />
      </div>

      {drilled && (
        <section aria-label="고르기" className="mt-6 space-y-4">
          <div>
            <p className="mb-2 text-[15px] font-bold">어느 나라 음식이요?</p>
            <div className="flex flex-wrap gap-2">
              <Chip selected={ctry === null} onClick={() => setCtry(null)}>모두</Chip>
              {COUNTRIES.map((c) => (
                <Chip key={c} selected={ctry === c} onClick={() => setCtry(c)}><span aria-hidden>{flag(c)}</span>{country(c)}</Chip>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-2 text-[15px] font-bold">얼마나 어렵게요?</p>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(levelLabel) as Level[]).map((l) => (
                <Chip key={l} selected={lvl === l} onClick={() => setLvl(lvl === l ? null : l)}>{levelLabel[l]}</Chip>
              ))}
            </div>
          </div>
        </section>
      )}

      <SectionTitle action={drilled ? <button type="button" onClick={() => { setCat(null); setCtry(null); setLvl(null); }} className="min-h-12 px-2 text-[14px] font-semibold text-muted">처음으로</button> : undefined}>
        {drilled ? `${categoryLabel[cat!]} 추천 6개` : "오늘의 추천"}
      </SectionTitle>

      {drilled ? (
        picks.loading ? <CardGridSkeleton /> :
        picks.error ? <ErrorState error={picks.error} onRetry={picks.reload} /> :
        !picks.data?.items.length ? <EmptyState title="아직 맞는 레시피가 없어요" body="나라나 난이도를 바꿔 봐요." /> :
        <FeedGrid items={picks.data.items.slice(0, 6)} />
      ) : (
        feed.loading || !ready ? <CardGridSkeleton /> :
        feed.error ? <ErrorState error={feed.error} onRetry={feed.reload} /> :
        !feed.data?.recommended.length ? <EmptyState title="추천할 레시피를 준비하고 있어요" /> :
        <FeedGrid items={feed.data.recommended.slice(0, 7)} />
      )}

      {!drilled && feed.data && <V3Sections feed={feed.data} />}
    </Screen>
  );
}

/**
 * 입력창이 먼저인 홈(DESIGN §9): 검색 · 가진 재료 · AI 추천을 한 입력창에서 시작한다.
 * 글자를 쓰면 찾기로, 제안 칩은 각 기능으로 바로 간다.
 */
function Composer() {
  const router = useRouter();
  const { user } = useAuth();
  const [text, setText] = useState("");
  const chips = [
    { label: "🥕 가진 재료로 찾기", href: "/search?mode=have" },
    { label: "✨ 이걸로 만들 수 있는 것 보여 줘", href: user ? "/kitchen" : "/login?next=/kitchen" },
    { label: "⏱ 30분 안에 끝나는 요리", href: "/search?mode=time&maxMinutes=30" },
  ];
  return (
    <div className="mt-4">
      <form role="search" aria-labelledby="composer-title" onSubmit={(e) => { e.preventDefault(); const q = text.trim(); router.push(q ? `/search?q=${encodeURIComponent(q)}` : "/search"); }}
        className="flex min-h-16 items-center gap-3 rounded-[28px] border border-line bg-paper py-2 pl-5 pr-2 focus-within:border-fg">
        <SearchIcon size={22} className="shrink-0 text-muted" />
        <label className="flex-1">
          <span className="sr-only">요리 이름, 재료, 나라</span>
          <input value={text} onChange={(e) => setText(e.target.value)} type="search" enterKeyHint="search"
            placeholder="김치볶음밥, 달걀이랑 두부, 이탈리아…" className="h-12 w-full bg-transparent text-[17px] outline-none placeholder:text-muted" />
        </label>
        <button type="submit" aria-label="찾기" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-inverse text-inverse-fg"><ArrowRight size={22} /></button>
      </form>
      <div className="mt-3 flex flex-wrap gap-2" aria-label="이렇게 시작해 봐요">
        {chips.map((c) => (
          <Link key={c.href} href={c.href} className="inline-flex min-h-12 items-center rounded-[20px] border border-line px-4 text-[15px] font-semibold hover:bg-stone">{c.label}</Link>
        ))}
      </div>
    </div>
  );
}

function BentoTile({ k, t, big, on, pick }: { k: Category; t: { title: string; subtitle: string }; big?: boolean; on: boolean; pick: () => void }) {
  const bg = k === "COOKING" ? "bg-tile-cream" : k === "BAKING" ? "bg-tile-butter" : "bg-tile-sage";
  const Icon = k === "COOKING" ? PotIcon : k === "BAKING" ? BreadIcon : JarIcon;
  return (
    <button type="button" onClick={pick} aria-pressed={on}
      className={`${bg} ${big ? "row-span-2 min-h-56" : "min-h-[6.5rem]"} relative flex flex-col justify-between overflow-hidden rounded-[22px] p-4 text-left ${on ? "ring-2 ring-fg" : ""}`}>
      <Icon size={big ? 44 : 30} strokeWidth={1.5} className="text-fg/70" />
      <span>
        <span className={`block font-serif font-bold ${big ? "text-2xl" : "text-lg"}`}>{t.title}</span>
        <span className="mt-0.5 block text-[13px] text-muted">{t.subtitle}</span>
      </span>
    </button>
  );
}

/** 이어서 하기: 올리브 카드 하나. 서버 기록이 있으면 그것을, 없으면 이 기기 기록을 쓴다. */
function ContinueCard({ feed, local }: { feed?: HomeFeed; local: CookProgress | null }) {
  const cc = feed?.continueCooking;
  const batch = feed?.continueBatch;
  let href: string | null = null, title = "", sub = "";
  if (cc) {
    href = `/recipes/${cc.recipe.slug}/cook`; title = cc.recipe.title; sub = `${cc.stepTotal}단계 중 ${cc.stepDone}단계까지 했어요`;
  } else if (local) {
    href = `/recipes/${local.slug}/cook`; title = local.title; sub = `${local.total}단계 중 ${local.step + 1}단계에서 멈췄어요`;
  } else if (batch) {
    href = "/kitchen#batches"; title = `${batch.name} · ${batch.day}일째`;
    sub = batch.nextAction ? `${dateText(batch.nextAction.at)}: ${batch.nextAction.text}` : "오늘 상태를 적어 봐요";
  }
  if (!href) return null;
  return (
    <Link href={href} className="mt-5 flex items-center gap-4 rounded-[22px] bg-olive p-5 text-white">
      <span className="flex-1">
        <span className="block text-[13px] font-semibold text-white/75">이어서 하기</span>
        <span className="mt-0.5 block font-serif text-xl font-bold">{title}</span>
        <span className="mt-0.5 block text-[14px] text-white/85">{sub}</span>
      </span>
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-saffron text-ink"><ArrowRight /></span>
    </Link>
  );
}


/** v3 홈 섹션: 제철 · 이번 주 인기 · 팔로우한 크리에이터. 서버가 준 것만 조용히 보여 준다(가로 스크롤 줄 없이). */
function V3Sections({ feed }: { feed: HomeFeed }) {
  const more = (href: string, label = "더 보기") => <Link href={href} className="inline-flex min-h-12 items-center px-2 text-[14px] font-semibold text-muted">{label}</Link>;
  const s = feed.seasonal;
  return (
    <>
      {s && (s.recipes.length > 0 || s.ingredients.length > 0) && (
        <section aria-labelledby="home-seasonal">
          <SectionTitle action={more("/seasonal")}><span id="home-seasonal">{s.month}월 제철{s.solarTerm ? ` · ${s.solarTerm.name}` : ""}</span></SectionTitle>
          {s.solarTerm && <p className="mb-3 text-[15px] text-muted">{s.solarTerm.description}</p>}
          {s.ingredients.length > 0 && (
            <div className="mb-4 flex flex-wrap gap-2">
              {s.ingredients.slice(0, 8).map((i) => (
                <Link key={i.slug} href={`/ingredients/${encodeURIComponent(i.slug)}`} className="inline-flex min-h-12 items-center rounded-[20px] border border-line px-4 text-[15px] font-semibold hover:bg-stone">{i.name}</Link>
              ))}
            </div>
          )}
          {s.recipes.length > 0 && <FeedGrid items={s.recipes.slice(0, 3)} />}
        </section>
      )}
      {feed.ranking && feed.ranking.length > 0 && (
        <section aria-labelledby="home-ranking">
          <SectionTitle action={more("/ranking", "순위 전체")}><span id="home-ranking">이번 주 인기</span></SectionTitle>
          <RankingList items={feed.ranking.slice(0, 5)} compact />
        </section>
      )}
      {feed.following && feed.following.length > 0 && (
        <section aria-labelledby="home-following">
          <SectionTitle action={more("/me/feed")}><span id="home-following">팔로우한 크리에이터의 새 레시피</span></SectionTitle>
          <FeedGrid items={feed.following.slice(0, 3)} />
        </section>
      )}
    </>
  );
}

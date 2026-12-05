"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Category, HomeFeed, Level, RecipeCard } from "@sotdam/shared";
import { categoryLabel, levelLabel } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/hooks";
import { useUnreadCount } from "@/lib/notifications";
import { latestCookProgress, type CookProgress } from "@/lib/storage";
import { country, dateText, flag } from "@/lib/format";
import { Screen, Chip, ChipLink, Headline, IconCircle, SearchPill, SectionTitle, TopBar } from "@/components/ui";
import { CardGridSkeleton, EmptyState, ErrorState, Skeleton } from "@/components/states";
import { FeedGrid } from "@/components/FeedGrid";
import { RecipeHeroCard, isAd } from "@/components/RecipeCard";
import { ArrowRight, BellIcon, SparkleIcon } from "@/components/Icons";
import { RankingList } from "@/components/RankingList";
import { TeamBanner } from "@/components/TeamBanner";
import { moreLinks } from "@/components/Nav";

const COUNTRIES = ["KR", "JP", "IT", "FR", "CN", "TH", "MX", "IN"];
const CATS: Category[] = ["COOKING", "BAKING", "FERMENTATION"];
/** 바로 가기: 자주 찾는 시작점 + 탭에 없는 메뉴 전부(DESIGN §10.1) */
const quick = [
  { href: "/kitchen/cook-now", label: "가진 재료로 찾기", emoji: "🥕" },
  { href: "/search?mode=time&maxMinutes=30", label: "30분 요리", emoji: "⏱" },
  ...moreLinks,
];

export function HomeClient() {
  const { user, ready } = useAuth();
  const unread = useUnreadCount(ready && !!user);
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
  const pickCat = (k: Category | null) => { setCat(k); setCtry(null); setLvl(null); };

  // 인기 레시피: 이번 주 순위가 있으면 그것, 없으면 추천에서 광고를 뺀 것
  const popular: RecipeCard[] = feed.data
    ? (feed.data.ranking?.length ? feed.data.ranking.map((e) => e.recipe) : feed.data.recommended.filter((x): x is RecipeCard => !isAd(x))).slice(0, 6)
    : [];
  const kitchenHref = user ? "/kitchen" : "/login?next=/kitchen";

  return (
    <Screen>
      <TopBar back={false}
        left={
          <Link href={user ? "/me" : "/login"} className="flex min-h-12 min-w-0 items-center gap-3">
            <span aria-hidden className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 border-white/80 bg-sage font-serif text-[18px] font-bold text-on-sage shadow-soft">
              {user ? user.displayName.slice(0, 1) : "솥"}
            </span>
            <span className="min-w-0 leading-tight">
              <span className="block text-[13px] text-muted">{user ? "안녕하세요," : "세계 레시피를 우리 집 부엌에서"}</span>
              <span className="block truncate text-[16px] font-bold">{user ? `${user.displayName}님` : ready ? "솥담 · 로그인" : "솥담"}</span>
            </span>
          </Link>
        }
        right={<>
          <IconCircle label="가진 재료로 AI 추천 받기" href={kitchenHref}><SparkleIcon size={22} /></IconCircle>
          <IconCircle label={`알림${unread ? `, 안 읽은 알림 ${unread}개` : ""}`} href={user ? "/notifications" : "/login?next=/notifications"} dot={unread > 0}><BellIcon size={22} /></IconCircle>
        </>} />

      <Headline id="home-title" className="mt-4" soft="오늘은 뭘" strong="만들어 볼까요?" />

      <div className="mt-5"><SearchPill href="/search" placeholder="요리 이름, 재료, 나라로 찾아요" /></div>

      {/* 분류 칩 줄 */}
      <div className="no-scrollbar -mx-[18px] mt-4 flex gap-2 overflow-x-auto px-[18px]" role="group" aria-label="분류">
        <Chip selected={!drilled} onClick={() => pickCat(null)}>전체</Chip>
        {CATS.map((k) => <Chip key={k} selected={cat === k} onClick={() => pickCat(k)}>{categoryLabel[k]}</Chip>)}
      </div>

      {drilled && (
        <section aria-label="고르기" className="mt-4 space-y-3">
          <div>
            <p className="mb-2 text-[15px] font-bold">어느 나라 음식이요?</p>
            <div className="no-scrollbar -mx-[18px] flex gap-2 overflow-x-auto px-[18px]">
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

      <TeamBanner />
      <ContinueCard feed={feed.data} local={local} />

      {drilled ? (
        <>
          <SectionTitle action={<button type="button" onClick={() => pickCat(null)} className="min-h-12 px-2 text-[14px] font-semibold text-muted">처음으로</button>}>
            {categoryLabel[cat!]} 추천 6개
          </SectionTitle>
          {picks.loading ? <CardGridSkeleton /> :
            picks.error ? <ErrorState error={picks.error} onRetry={picks.reload} /> :
            !picks.data?.items.length ? <EmptyState title="아직 맞는 레시피가 없어요" body="나라나 난이도를 바꿔 봐요." /> :
            <FeedGrid items={picks.data.items.slice(0, 6)} />}
        </>
      ) : (
        <>
          <section aria-labelledby="home-popular">
            <SectionTitle action={<Link href="/ranking" className="inline-flex min-h-12 items-center px-2 text-[14px] font-semibold text-muted">순위 전체</Link>}>
              <span id="home-popular">인기 레시피</span>
            </SectionTitle>
            {feed.loading || !ready ? (
              <div className="flex gap-3" aria-busy="true" aria-label="불러오는 중이에요"><Skeleton className="aspect-[4/5] w-[82%] shrink-0 rounded-[28px]" /><Skeleton className="aspect-[4/5] w-[12%] shrink-0 rounded-[28px]" /></div>
            ) : feed.error ? <ErrorState error={feed.error} onRetry={feed.reload} compact /> :
              !popular.length ? <EmptyState title="인기 레시피를 모으고 있어요" /> : (
              <div className="no-scrollbar -mx-[18px] flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-[18px] px-[18px] pb-1" aria-label="인기 레시피 넘겨 보기">
                {popular.map((r) => <RecipeHeroCard key={r.id} r={r} className="w-[82%]" />)}
              </div>
            )}
          </section>

          <section aria-labelledby="home-quick">
            <SectionTitle><span id="home-quick">바로 가기</span></SectionTitle>
            <nav aria-labelledby="home-quick" className="no-scrollbar -mx-[18px] grid auto-cols-max grid-flow-col grid-rows-2 gap-2 overflow-x-auto px-[18px]">
              {quick.map((l) => <ChipLink key={l.href} href={l.href}><span aria-hidden>{l.emoji}</span>{l.label}</ChipLink>)}
            </nav>
          </section>

          <SectionTitle>오늘의 추천</SectionTitle>
          {feed.loading || !ready ? <CardGridSkeleton /> :
            feed.error ? <ErrorState error={feed.error} onRetry={feed.reload} /> :
            !feed.data?.recommended.length ? <EmptyState title="추천할 레시피를 준비하고 있어요" /> :
            <FeedGrid items={feed.data.recommended.slice(0, 7)} />}

          {feed.data && <V3Sections feed={feed.data} />}
        </>
      )}
    </Screen>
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
    <Link href={href} className="glass mt-5 flex items-center gap-4 rounded-[28px] p-5 shadow-soft">
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] font-semibold text-muted">이어서 하기</span>
        <span className="mt-0.5 block truncate text-[19px] font-extrabold">{title}</span>
        <span className="mt-0.5 block text-[14px] text-muted">{sub}</span>
      </span>
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-sage text-on-sage"><ArrowRight /></span>
    </Link>
  );
}


/** v3 홈 섹션: 제철 · 이번 주 인기 · 팔로우한 크리에이터. 서버가 준 것만 조용히 보여 준다. */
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
            <div className="no-scrollbar -mx-[18px] mb-4 flex gap-2 overflow-x-auto px-[18px]">
              {s.ingredients.slice(0, 8).map((i) => (
                <ChipLink key={i.slug} href={`/ingredients/${encodeURIComponent(i.slug)}`}>{i.name}</ChipLink>
              ))}
            </div>
          )}
          {s.recipes.length > 0 && <FeedGrid items={s.recipes.slice(0, 4)} />}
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
          <FeedGrid items={feed.following.slice(0, 4)} />
        </section>
      )}
    </>
  );
}

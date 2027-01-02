"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Category, HomeFeed, PuzzleState, RecipeCard, RecipeQuery } from "@sotdam/shared";
import { categoryLabel, ingredientName, nextActionText, solarTermText, t, tk } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/hooks";
import { useUnreadCount } from "@/lib/notifications";
import { latestCookProgress, type CookProgress } from "@/lib/storage";
import { dateText } from "@/lib/format";
import { Screen, ChipLink, IconCircle, MoreLink, SearchPill, SectionTitle } from "@/components/ui";
import { CardGridSkeleton, EmptyState, ErrorState, Skeleton } from "@/components/states";
import { FeedGrid } from "@/components/FeedGrid";
import { hasPhoto, isAd } from "@/components/RecipeCard";
import { WideRecipeCard } from "@/components/WideRecipeCard";
import { Cover } from "@/components/Cover";
import { BellIcon, BowlIcon, BreadIcon, ChevronRight, ClockIcon, FishIcon, GridIcon, JarIcon, LeafIcon, SearchIcon, SparkleIcon, UserIcon, UtensilsIcon } from "@/components/Icons";
import { RankingList } from "@/components/RankingList";
import { TeamBanner } from "@/components/TeamBanner";
import { PotCard } from "@/components/play/PotCard";

/** 분류 원(DESIGN §17.4 "아이콘 원 + 아래 글자"): 고르면 원이 주황이 되고 아래에 추천 6개 */
type HomeCat = { key: string; label: string; query: RecipeQuery; more: string; Icon: (p: { size?: number; strokeWidth?: number }) => React.ReactNode };
const HOME_CATS: HomeCat[] = [
  { key: "KR", label: tk("한식"), query: { country: "KR" }, more: "/search?mode=country&country=KR", Icon: BowlIcon },
  { key: "IT", label: tk("이탈리아"), query: { country: "IT" }, more: "/search?mode=country&country=IT", Icon: UtensilsIcon },
  { key: "JP", label: tk("일식"), query: { country: "JP" }, more: "/search?mode=country&country=JP", Icon: FishIcon },
  { key: "QUICK", label: tk("간단요리"), query: { maxMinutes: 20 }, more: "/search?mode=time&maxMinutes=15", Icon: ClockIcon },
  { key: "LIGHT", label: tk("가벼운 한 끼"), query: { sort: "KCAL_ASC" }, more: "/search?sort=KCAL_ASC", Icon: LeafIcon },
  { key: "BAKING", label: categoryLabel.BAKING, query: { category: "BAKING" as Category }, more: "/search?category=BAKING", Icon: BreadIcon },
  { key: "FERMENTATION", label: categoryLabel.FERMENTATION, query: { category: "FERMENTATION" as Category }, more: "/search?category=FERMENTATION", Icon: JarIcon },
];
/** 바로 가기 네 개(DESIGN §25). 나머지 메뉴는 모두 '나' 화면의 전체 메뉴에 있다 */
const quick = [
  { href: "/play", label: tk("게임"), emoji: "🍲" },
  { href: "/kitchen/cook-now", label: tk("냉장고털기"), emoji: "🧊" },
  { href: "/search?mode=country", label: tk("세계 한 솥"), emoji: "🌏" },
  { href: "/me/passport", label: tk("내 기록"), emoji: "🛂" },
];

export function HomeClient({ initial, puzzle }: { initial?: HomeFeed; puzzle?: PuzzleState }) {
  const { user, ready } = useAuth();
  const unread = useUnreadCount(ready && !!user);
  const feed = useAsync(() => api.home(), [user?.id], ready, `home:${user?.id ?? ""}`, initial);
  const [local, setLocal] = useState<CookProgress | null>(null);
  useEffect(() => setLocal(latestCookProgress()), []);

  const [catKey, setCatKey] = useState<string | null>(null);
  const cat = HOME_CATS.find((c) => c.key === catKey) ?? null;
  const picks = useAsync(
    () => api.recipes.list({ sort: "VERIFIED", ...cat!.query, size: 6 }),
    [catKey], !!cat, `home-cat:${catKey}`,
  );

  const recommended = feed.data ? feed.data.recommended.filter((x): x is RecipeCard => !isAd(x)) : [];
  // 오늘의 추천: 추천 중 사진 있는 첫 레시피(사진 없는 레시피는 대표로 쓰지 않는다, §11.2)
  const featured = recommended.find(hasPhoto) ?? null;
  // 인기 레시피: 이번 주 순위 → 추천 순으로 채우되, 사진 없는 레시피는 쓰지 않는다(§11.2). 대표와 겹치지 않게 4개.
  const popular: RecipeCard[] = [];
  if (feed.data) {
    for (const r of [...(feed.data.ranking ?? []).map((e) => e.recipe), ...recommended]) {
      if (popular.length >= 4) break;
      if (hasPhoto(r) && r.id !== featured?.id && !popular.some((x) => x.id === r.id)) popular.push(r);
    }
  }
  const loading = (feed.loading || !ready) && !feed.data;
  const name = user?.displayName;

  return (
    <Screen>
      {/* 홈 머리(DESIGN §18.4): 프로필 원 + 인사 한 줄 / 오른쪽 AI·찾기·알림 원 */}
      <header className="flex min-h-16 items-center gap-3 pt-2">
        <Link href={user ? "/me" : "/login"} aria-label={user ? t("내 정보") : t("로그인")} className="flex h-12 w-12 shrink-0 items-center justify-center">
          <span aria-hidden className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-full bg-[var(--sd-color-bg-neutral-weak)] text-[18px] font-bold text-fg">
            {name ? name.slice(0, 1) : <UserIcon size={22} />}
          </span>
        </Link>
        <p className="min-w-0 flex-1 truncate text-[16px] font-semibold tracking-[-0.01em]">
          {name ? t("안녕하세요, {name}님", { name }) : t("안녕하세요")} <span aria-hidden>👋</span>
        </p>
        <div className="-mr-1 flex shrink-0 items-center gap-1">
          <IconCircle label={t("솥담 AI에게 물어보기")} href="/ai" className="!h-11 !w-11 !border-0 !bg-transparent text-[var(--gold)]"><SparkleIcon size={21} /></IconCircle>
          <IconCircle label={t("찾기")} href="/search" className="!h-11 !w-11 !border-0 !bg-transparent"><SearchIcon size={21} /></IconCircle>
          <IconCircle label={unread ? t("알림, 안 읽은 알림 {n}개", { n: unread }) : t("알림")} href="/notifications" dot={unread > 0} className="!h-11 !w-11 !border-0 !bg-[var(--sd-color-bg-neutral-weak)]"><BellIcon size={20} /></IconCircle>
        </div>
      </header>

      {/* 오늘의 한 솥: 홈 맨 위에서 로그인 없이 바로 시작 */}
      <PotCard initial={puzzle} />

      <h1 id="home-title" className="headline mt-6">{t("오늘 뭐 만들어 볼까요?")}</h1>
      <div className="mt-4"><SearchPill href="/search?focus=1" filterHref="/search?filters=1" placeholder={t("레시피·재료 검색")} /></div>

      <nav aria-label={t("바로 가기")} className="mt-4 grid grid-cols-4 gap-2">
        {quick.map((l) => (
          <Link key={l.href} href={l.href} className="sd-press card flex min-h-[84px] flex-col items-center justify-center gap-1 px-1 py-3 text-center text-[15px] font-bold leading-tight">
            <span aria-hidden className="text-[26px]">{l.emoji}</span>{t(l.label)}
          </Link>
        ))}
      </nav>

      {/* 세계 레시피 지도(DESIGN §26) */}
      <Link href="/map" className="sd-press mt-3 flex min-h-[72px] items-center gap-3 rounded-[20px] bg-[#0c4a57] px-5 py-3 text-white">
        <span aria-hidden className="text-[28px]">🗺️</span>
        <span className="min-w-0 flex-1"><b className="block text-[17px]">{t("세계 레시피 지도")}</b><span className="block text-[14px] text-white/90">{t("나라를 눌러 그 나라 요리를 만나요")}</span></span>
        <span aria-hidden className="text-[22px]">›</span>
      </Link>

      {/* 분류 원 줄 */}
      <div className="no-scrollbar -mx-5 mt-5 flex gap-1 overflow-x-auto px-4" role="group" aria-label={t("분류")}>
        <CatCircle label={t("전체")} Icon={GridIcon} selected={!cat} onClick={() => setCatKey(null)} />
        {HOME_CATS.map((c) => <CatCircle key={c.key} label={t(c.label)} Icon={c.Icon} selected={catKey === c.key} onClick={() => setCatKey(catKey === c.key ? null : c.key)} />)}
      </div>

      {/* 하던 요리가 있으면 가장 먼저 이어서 한다(DESIGN §20.5) */}
      <ContinueCard feed={feed.data} local={local} />

      {cat ? (
        <section aria-labelledby="home-picks">
          <SectionTitle action={<MoreLink href={cat.more} />}><span id="home-picks">{t("{label} 추천", { label: t(cat.label) })}</span></SectionTitle>
          {picks.loading ? <CardGridSkeleton count={4} /> :
            picks.error ? <ErrorState error={picks.error} onRetry={picks.reload} /> :
            !picks.data?.items.length ? <EmptyState title={t("아직 맞는 레시피가 없어요")} body={t("다른 분류를 골라 봐요.")} /> :
            <FeedGrid items={[...picks.data.items.filter(hasPhoto), ...picks.data.items.filter((r) => !hasPhoto(r))].slice(0, 6)} />}
        </section>
      ) : (
        <section aria-labelledby="home-popular">
          <SectionTitle action={<MoreLink href="/ranking" />}><span id="home-popular">{t("인기 레시피")}</span></SectionTitle>
          {loading ? <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="aspect-[4/3] w-full rounded-[24px]" />)}</div> :
            feed.error ? <ErrorState error={feed.error} onRetry={feed.reload} compact /> :
            !featured && !popular.length ? <EmptyState title={t("인기 레시피를 모으고 있어요")} /> :
            <div className="space-y-6">
              {featured && <WideRecipeCard r={featured} eager label={t("오늘의 추천")} />}
              {popular.map((r) => <WideRecipeCard key={r.id} r={r} />)}
            </div>}
        </section>
      )}

      <TeamBanner />

      {!cat && (
        <>
          {feed.data && feed.data.recommended.length > 1 && (
            <section aria-labelledby="home-more">
              <SectionTitle action={<MoreLink href="/search?sort=POPULAR" />}><span id="home-more">{t("더 골라 보기")}</span></SectionTitle>
              <FeedGrid items={feed.data.recommended.filter((x) => isAd(x) || (x.id !== featured?.id && hasPhoto(x))).slice(0, 6)} />
            </section>
          )}

          {feed.data && <V3Sections feed={feed.data} />}
          <Link href="/me" className="sd-press mt-8 flex min-h-14 items-center justify-center rounded-full border border-line text-[16px] font-bold">{t("전체 메뉴 보기")}</Link>
        </>
      )}
    </Screen>
  );
}

/** 분류 원(DESIGN §18.4): 56px 크림색 원 안 갈색 아이콘 + 아래 글자. 고르면 호박 노랑 원 + 짙은 갈색 아이콘 */
function CatCircle({ label, Icon, selected, onClick }: { label: string; Icon: HomeCat["Icon"]; selected: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={selected} className="sd-press-sm flex w-[74px] shrink-0 flex-col items-center gap-2 py-1">
      <span className={`flex h-14 w-14 items-center justify-center rounded-full ${selected ? "bg-sd-brand-solid text-sd-fg-on-brand" : "bg-[var(--sd-color-bg-neutral-weak)] text-[var(--gold)]"}`}>
        <Icon size={24} strokeWidth={1.9} />
      </span>
      <span className={`max-w-full truncate text-[14px] tracking-[-0.02em] ${selected ? "font-bold text-fg" : "font-medium text-muted"}`}>{label}</span>
    </button>
  );
}

/** 이어서 하기: 올리브 카드 하나. 서버 기록이 있으면 그것을, 없으면 이 기기 기록을 쓴다. */
function ContinueCard({ feed, local }: { feed?: HomeFeed; local: CookProgress | null }) {
  const cc = feed?.continueCooking;
  const batch = feed?.continueBatch;
  let href: string | null = null, title = "", sub = "";
  if (cc) {
    href = `/recipes/${cc.recipe.slug}/cook`; title = cc.recipe.title; sub = t("{total}단계 중 {done}단계까지 했어요", { total: cc.stepTotal, done: cc.stepDone });
  } else if (local) {
    href = `/recipes/${local.slug}/cook`; title = local.title; sub = t("{total}단계 중 {step}단계에서 멈췄어요", { total: local.total, step: local.step + 1 });
  } else if (batch) {
    href = "/kitchen#batches"; title = t("{name} · {day}일째", { name: batch.name, day: batch.day });
    sub = batch.nextAction ? `${dateText(batch.nextAction.at)}: ${nextActionText(batch.nextAction)}` : t("오늘 상태를 적어 봐요");
  }
  if (!href) return null;
  return (
    <Link href={href} className="card mt-5 flex items-center gap-4 p-3 pr-2">
      <span className="h-16 w-16 shrink-0 overflow-hidden rounded-[16px]">
        {cc ? <Cover src={cc.recipe.coverUrl} alt="" category={cc.recipe.category} iconSize={24} dish={cc.recipe} />
          : <Cover alt="" iconSize={24} category={batch && !local ? "FERMENTATION" : "COOKING"} dish={{ title: local ? local.title : batch?.name ?? null, category: batch && !local ? "FERMENTATION" : "COOKING" }} />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] font-semibold text-muted">{t("이어서 하기")}</span>
        <span className="dish-title mt-0.5 block truncate text-[18px]">{title}</span>
        <span className="mt-0.5 block text-[14px] text-muted">{sub}</span>
      </span>
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-sage text-on-sage"><ChevronRight size={22} /></span>
    </Link>
  );
}


/** v3 홈 섹션: 제철 · 이번 주 인기 · 팔로우한 크리에이터. 서버가 준 것만 조용히 보여 준다. */
function V3Sections({ feed }: { feed: HomeFeed }) {
  const more = (href: string, label?: string) => <MoreLink href={href}>{label ?? t("더보기")}</MoreLink>;
  const s = feed.seasonal;
  return (
    <>
      {s && (s.recipes.length > 0 || s.ingredients.length > 0) && (
        <section aria-labelledby="home-seasonal">
          <SectionTitle action={more("/seasonal")}><span id="home-seasonal">{t("{month}월 제철", { month: s.month })}{s.solarTerm ? ` · ${solarTermText(s.solarTerm).name}` : ""}</span></SectionTitle>
          {s.solarTerm && <p className="mb-3 text-[15px] text-muted">{solarTermText(s.solarTerm).description}</p>}
          {s.ingredients.length > 0 && (
            <div className="no-scrollbar -mx-5 mb-4 flex gap-2 overflow-x-auto px-5">
              {s.ingredients.slice(0, 8).map((i) => (
                <ChipLink key={i.slug} href={`/ingredients/${encodeURIComponent(i.slug)}`}>{ingredientName(i)}</ChipLink>
              ))}
            </div>
          )}
          {s.recipes.length > 0 && <FeedGrid items={s.recipes.slice(0, 4)} />}
        </section>
      )}
      {feed.ranking && feed.ranking.length > 0 && (
        <section aria-labelledby="home-ranking">
          <SectionTitle action={more("/ranking", t("순위 전체"))}><span id="home-ranking">{t("이번 주 인기")}</span></SectionTitle>
          <RankingList items={feed.ranking.slice(0, 5)} compact />
        </section>
      )}
      {feed.following && feed.following.length > 0 && (
        <section aria-labelledby="home-following">
          <SectionTitle action={more("/me/feed")}><span id="home-following">{t("팔로우한 크리에이터의 새 레시피")}</span></SectionTitle>
          <FeedGrid items={feed.following.slice(0, 4)} />
        </section>
      )}
    </>
  );
}

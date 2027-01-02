"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Category, HomeFeed, IconKey, PuzzleState, RecipeCard, RecipeQuery } from "@sotdam/shared";
import { categoryLabel, ingredientIcon, ingredientName, nextActionText, solarTermText, t, tk } from "@sotdam/shared";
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
import { BellIcon, ChevronRight, Ic, PlayIcon, SearchIcon, SparkleIcon, UserIcon } from "@/components/Icons";
import { RankingList } from "@/components/RankingList";
import { TeamBanner } from "@/components/TeamBanner";
import { PotCard } from "@/components/play/PotCard";

/** 분류 칸(DESIGN §28 "아이콘 칸 + 아래 글자"): 고르면 칸이 노랑이 되고 아래에 추천 6개 */
type HomeCat = { key: string; label: string; query: RecipeQuery; more: string; icon: IconKey };
const HOME_CATS: HomeCat[] = [
  { key: "KR", label: tk("한식"), query: { country: "KR" }, more: "/search?mode=country&country=KR", icon: "rice" },
  { key: "IT", label: tk("이탈리아"), query: { country: "IT" }, more: "/search?mode=country&country=IT", icon: "noodles" },
  { key: "JP", label: tk("일식"), query: { country: "JP" }, more: "/search?mode=country&country=JP", icon: "fish" },
  { key: "QUICK", label: tk("간단요리"), query: { maxMinutes: 20 }, more: "/search?mode=time&maxMinutes=15", icon: "clock" },
  { key: "LIGHT", label: tk("가벼운 한 끼"), query: { sort: "KCAL_ASC" }, more: "/search?sort=KCAL_ASC", icon: "cabbage" },
  { key: "BAKING", label: categoryLabel.BAKING, query: { category: "BAKING" as Category }, more: "/search?category=BAKING", icon: "bread" },
  { key: "FERMENTATION", label: categoryLabel.FERMENTATION, query: { category: "FERMENTATION" as Category }, more: "/search?category=FERMENTATION", icon: "jar" },
];
/** 바로 가기 네 개(DESIGN §25). 나머지 메뉴는 모두 '나' 화면의 전체 메뉴에 있다 */
const quick = [
  { href: "/play", label: tk("게임"), icon: "dice" },
  { href: "/kitchen/cook-now", label: tk("냉장고털기"), icon: "fridge" },
  { href: "/search?mode=country", label: tk("세계 한 솥"), icon: "globe" },
  { href: "/me/passport", label: tk("내 기록"), icon: "stamp" },
] as const;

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
      <header className="flex min-h-12 items-center gap-[11px] pt-1">
        <Link href={user ? "/me" : "/login"} aria-label={user ? t("내 정보") : t("로그인")} className="flex h-12 w-12 shrink-0 items-center justify-center">
          <span aria-hidden className="flex h-[46px] w-[46px] items-center justify-center overflow-hidden rounded-full bg-[var(--sd-color-bg-neutral-weak)] text-[18px] font-bold text-fg">
            {name ? name.slice(0, 1) : <UserIcon size={22} />}
          </span>
        </Link>
        <p className="min-w-0 flex-1 truncate text-[16px] font-semibold ">
          {name ? t("안녕하세요, {name}님", { name }) : t("안녕하세요")}
        </p>
        <div className="flex shrink-0 items-center gap-2">
          <IconCircle label={t("솥담 AI에게 물어보기")} href="/ai"><SparkleIcon size={20} /></IconCircle>
          <IconCircle label={t("찾기")} href="/search"><SearchIcon size={20} /></IconCircle>
          <IconCircle label={unread ? t("알림, 안 읽은 알림 {n}개", { n: unread }) : t("알림")} href="/notifications" dot={unread > 0}><BellIcon size={20} /></IconCircle>
        </div>
      </header>

      {/* 오늘의 한 솥: 홈 맨 위에서 로그인 없이 바로 시작 */}
      <PotCard initial={puzzle} />

      <h1 id="home-title" className="headline mt-[22px]">{t("오늘 뭐 만들어 볼까요?")}</h1>
      <div className="mt-3.5"><SearchPill href="/search?focus=1" filterHref="/search?filters=1" placeholder={t("레시피·재료 검색")} /></div>

      <nav aria-label={t("바로 가기")} className="mt-[22px] grid grid-cols-4 gap-2">
        {quick.map((l) => (
          <Link key={l.href} href={l.href} className="sd-press flex flex-col items-center gap-[9px] rounded-[20px] bg-stone px-1 pb-[15px] pt-[17px] text-center text-[14px] font-semibold leading-[19px] tracking-[-0.4px]">
            <Ic name={l.icon} size={23} exact />{t(l.label)}
          </Link>
        ))}
      </nav>

      {/* 세계 레시피 지도(DESIGN §26) */}
      <Link href="/map" className="sd-press mt-[22px] flex items-center gap-[13px] rounded-[20px] border border-line p-3 pr-3.5">
        <span aria-hidden className="icon-tile is-warm"><Ic name="pin" size={21} exact /></span>
        <span className="min-w-0 flex-1"><b className="block text-[16px] font-semibold leading-[22px] tracking-[-0.4px]">{t("세계 레시피 지도")}</b><span className="block text-[14px] leading-5 text-muted">{t("나라를 눌러 그 나라 요리를 만나요")}</span></span>
        <ChevronRight size={19} />
      </Link>

      {/* 분류 칸: 한 줄에 넷 */}
      <div className="mt-[22px] grid grid-cols-4 gap-y-3.5" role="group" aria-label={t("분류")}>
        <CatCircle label={t("전체")} icon="grid" selected={!cat} onClick={() => setCatKey(null)} />
        {HOME_CATS.map((c) => <CatCircle key={c.key} label={t(c.label)} icon={c.icon} selected={catKey === c.key} onClick={() => setCatKey(catKey === c.key ? null : c.key)} />)}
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
          {loading ? <div className="flex gap-3.5 overflow-hidden">{[0, 1].map((i) => <Skeleton key={i} className="h-44 w-[272px] shrink-0" />)}</div> :
            feed.error ? <ErrorState error={feed.error} onRetry={feed.reload} compact /> :
            !featured && !popular.length ? <EmptyState title={t("인기 레시피를 모으고 있어요")} /> :
            <div className="no-scrollbar -mx-5 flex snap-x scroll-px-5 gap-3.5 overflow-x-auto px-5">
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
          <Link href="/me" className="sd-press mt-[26px] flex h-[54px] items-center justify-center rounded-[17px] border border-line text-[16px] font-semibold">{t("전체 메뉴 보기")}</Link>
        </>
      )}
    </Screen>
  );
}

/** 분류 칸(DESIGN §28): 56px 회색 칸 안 선 아이콘 + 아래 글자. 고르면 노랑 칸 + 굵은 글자 */
function CatCircle({ label, icon, selected, onClick }: { label: string; icon: IconKey; selected: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={selected} className="sd-press-sm flex min-w-0 flex-col items-center gap-[7px]">
      <span className={`flex h-14 w-14 items-center justify-center rounded-[18px] ${selected ? "bg-sd-brand-solid" : "bg-stone"}`}>
        <Ic name={icon} size={22} exact />
      </span>
      <span className={`max-w-full text-[13px] leading-[18px] tracking-[-0.4px] ${selected ? "font-semibold" : "font-medium"}`}>{label}</span>
    </button>
  );
}

/** 이어서 하기: 카드 하나. 서버 기록이 있으면 그것을, 없으면 이 기기 기록을 쓴다. */
function ContinueCard({ feed, local }: { feed?: HomeFeed; local: CookProgress | null }) {
  const cc = feed?.continueCooking;
  const batch = feed?.continueBatch;
  let href: string | null = null, title = "", sub = "";
  if (cc) {
    href = `/recipes/${cc.recipe.slug}/cook`; title = cc.recipe.title; sub = t("{total}단계 중 {done}단계까지 했어요", { total: cc.stepTotal, done: cc.stepDone });
  } else if (local) {
    href = `/recipes/${local.slug}/cook`; title = local.title; sub = t("{total}단계 중 {step}단계에서 멈췄어요", { total: local.total, step: local.step + 1 });
  } else if (batch) {
    href = "/kitchen#batches"; title = t("{name}, {day}일째", { name: batch.name, day: batch.day });
    sub = batch.nextAction ? `${dateText(batch.nextAction.at)}: ${nextActionText(batch.nextAction)}` : t("오늘 상태를 적어 봐요");
  }
  if (!href) return null;
  return (
    <Link href={href} className="card sd-press mt-[22px] flex items-center gap-[13px] p-2.5 pr-3">
      <span className="h-[60px] w-[60px] shrink-0 overflow-hidden rounded-[15px]">
        {cc ? <Cover src={cc.recipe.coverUrl} alt="" category={cc.recipe.category} iconSize={24} dish={cc.recipe} />
          : <Cover alt="" iconSize={24} category={batch && !local ? "FERMENTATION" : "COOKING"} dish={{ title: local ? local.title : batch?.name ?? null, category: batch && !local ? "FERMENTATION" : "COOKING" }} />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] leading-[18px] text-muted">{t("이어서 하기")}</span>
        <span className="block truncate text-[16px] font-semibold leading-[22px] tracking-[-0.5px]">{title}</span>
        <span className="block text-[14px] leading-5 text-muted">{sub}</span>
      </span>
      <span className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-[14px] bg-sd-brand-solid"><PlayIcon size={15} /></span>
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
          <SectionTitle action={more("/seasonal")}><span id="home-seasonal">{t("{month}월 제철", { month: s.month })}{s.solarTerm ? `, ${solarTermText(s.solarTerm).name}` : ""}</span></SectionTitle>
          {s.solarTerm && <p className="mb-3 text-[15px] leading-[23px] text-muted">{solarTermText(s.solarTerm).description}</p>}
          {s.ingredients.length > 0 && (
            <div className="mb-4 flex flex-wrap gap-x-2 gap-y-0">
              {s.ingredients.slice(0, 8).map((i) => (
                <ChipLink key={i.slug} icon={<Ic name={ingredientIcon(i.name)} size={16} exact />} href={`/ingredients/${encodeURIComponent(i.slug)}`}>{ingredientName(i)}</ChipLink>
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

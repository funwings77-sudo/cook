"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Category, HomeFeed, RecipeCard, RecipeQuery } from "@sotdam/shared";
import { categoryLabel, ingredientName, nextActionText, solarTermText, t, tk } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/hooks";
import { useUnreadCount } from "@/lib/notifications";
import { latestCookProgress, type CookProgress } from "@/lib/storage";
import { dateText } from "@/lib/format";
import { Screen, Chip, ChipLink, IconCircle, MoreLink, SearchPill, SectionTitle } from "@/components/ui";
import { CardGridSkeleton, EmptyState, ErrorState, Skeleton } from "@/components/states";
import { FeedGrid } from "@/components/FeedGrid";
import { SavePill, hasPhoto, isAd, oneLine } from "@/components/RecipeCard";
import { SponsorBadge } from "@/components/v4ui";
import { Cover } from "@/components/Cover";
import { BellIcon, ChevronRight, FridgeIcon, SearchIcon, SparkleIcon, UserIcon } from "@/components/Icons";
import { RankingList } from "@/components/RankingList";
import { TeamBanner } from "@/components/TeamBanner";
import { moreLinks } from "@/components/Nav";

/** 분류 칩(DESIGN §12.2 "전체·한식·양식·간단요리·다이어트…"를 우리 분류로): 고르면 아래에 추천 6개 */
type HomeCat = { key: string; label: string; query: RecipeQuery; more: string };
const HOME_CATS: HomeCat[] = [
  { key: "KR", label: tk("한식"), query: { country: "KR" }, more: "/search?mode=country&country=KR" },
  { key: "IT", label: tk("이탈리아"), query: { country: "IT" }, more: "/search?mode=country&country=IT" },
  { key: "JP", label: tk("일식"), query: { country: "JP" }, more: "/search?mode=country&country=JP" },
  { key: "QUICK", label: tk("간단요리"), query: { maxMinutes: 20 }, more: "/search?mode=time&maxMinutes=15" },
  { key: "LIGHT", label: tk("가벼운 한 끼"), query: { sort: "KCAL_ASC" }, more: "/search?sort=KCAL_ASC" },
  { key: "BAKING", label: categoryLabel.BAKING, query: { category: "BAKING" as Category }, more: "/search?category=BAKING" },
  { key: "FERMENTATION", label: categoryLabel.FERMENTATION, query: { category: "FERMENTATION" as Category }, more: "/search?category=FERMENTATION" },
];
/** 바로 가기: 자주 찾는 시작점 + 탭에 없는 메뉴 전부(DESIGN §10.1) */
const quick = [
  { href: "/kitchen/cook-now", label: tk("냉장고털기"), emoji: "🧊" },
  { href: "/search?mode=time&maxMinutes=30", label: tk("30분 요리"), emoji: "⏱" },
  ...moreLinks,
];

export function HomeClient() {
  const { user, ready } = useAuth();
  const unread = useUnreadCount(ready && !!user);
  const feed = useAsync(() => api.home(), [user?.id], ready, `home:${user?.id ?? ""}`);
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
  const loading = feed.loading || !ready;
  const name = user?.displayName;

  return (
    <Screen>
      {/* 홈 머리: 프로필 원 + 큰 제목 + muted 한 줄 / 오른쪽 AI·찾기·종 */}
      <header className="flex min-h-16 items-center gap-3 pt-2">
        <Link href={user ? "/me" : "/login"} aria-label={user ? t("내 정보") : t("로그인")} className="flex h-12 w-12 shrink-0 items-center justify-center">
          <span aria-hidden className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-full bg-glass-strong text-[17px] font-bold text-fg ring-1 ring-[var(--line)]">
            {name ? name.slice(0, 1) : <UserIcon size={22} />}
          </span>
        </Link>
        <div className="min-w-0 flex-1 leading-tight">
          <p className="eyebrow flex items-center gap-2 truncate"><span aria-hidden className="gold-rule shrink-0" />{name ? t("{name}님을 위한 오늘의 한 끼", { name }) : t("오늘 추천하는 한 끼")}</p>
          <h1 id="home-title" className="mt-1 truncate font-serif text-[28px] font-bold tracking-[-0.025em]">{t("오늘의 레시피")}</h1>
        </div>
        {/* 오른쪽 아이콘 셋(AI · 찾기 · 알림)은 붙여 두어 제목 자리를 남긴다(누르는 칸은 44px 유지) */}
        <div className="-mr-1.5 flex shrink-0 items-center">
          <IconCircle label={t("솥담 AI에게 물어보기")} href="/ai" className="!h-11 !w-11 !border-0 !bg-transparent text-[var(--gold)]"><SparkleIcon size={22} /></IconCircle>
          <IconCircle label={t("찾기")} href="/search" className="!h-11 !w-11 !border-0 !bg-transparent"><SearchIcon size={22} /></IconCircle>
          <IconCircle label={unread ? t("알림, 안 읽은 알림 {n}개", { n: unread }) : t("알림")} href={user ? "/notifications" : "/login?next=/notifications"} dot={unread > 0} className="!h-11 !w-11 !border-0 !bg-transparent"><BellIcon size={23} /></IconCircle>
        </div>
      </header>

      {/* 오늘의 추천 카드 */}
      <section aria-labelledby="home-featured" className="mt-3">
        <h2 id="home-featured" className="sr-only">{t("오늘의 추천")}</h2>
        {loading ? <Skeleton className="aspect-[4/5] w-full rounded-[18px]" />
          : feed.error ? <ErrorState error={feed.error} onRetry={feed.reload} compact />
          : featured ? <FeaturedCard r={featured} />
          : <EmptyState title={t("추천할 레시피를 준비하고 있어요")} />}
      </section>

      <div className="mt-4"><SearchPill href="/search?focus=1" filterHref="/search?filters=1" /></div>
      <Link href="/kitchen/cook-now" className="card mt-2 flex items-center gap-3 p-3 pr-2">
        <span aria-hidden className="accent-soft flex h-11 w-11 shrink-0 items-center justify-center rounded-full"><FridgeIcon size={21} /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-bold">{t("냉장고털기")}</span>
          <span className="block truncate text-[13px] text-muted">{t("가진 재료로 만들 수 있는 요리를 순서대로 보여 줘요")}</span>
        </span>
        <ChevronRight size={20} className="shrink-0 text-faint" />
      </Link>

      {/* 분류 칩 줄 */}
      <div className="no-scrollbar -mx-5 mt-2 flex gap-2 overflow-x-auto px-5" role="group" aria-label={t("분류")}>
        <Chip selected={!cat} onClick={() => setCatKey(null)}>{t("전체")}</Chip>
        {HOME_CATS.map((c) => <Chip key={c.key} selected={catKey === c.key} onClick={() => setCatKey(catKey === c.key ? null : c.key)}>{t(c.label)}</Chip>)}
      </div>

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
          {loading ? <CardGridSkeleton count={4} /> :
            feed.error ? <ErrorState error={feed.error} onRetry={feed.reload} compact /> :
            !popular.length ? <EmptyState title={t("인기 레시피를 모으고 있어요")} /> :
            <FeedGrid items={popular} />}
        </section>
      )}

      <TeamBanner />
      <ContinueCard feed={feed.data} local={local} />

      {!cat && (
        <>
          <section aria-labelledby="home-quick">
            <SectionTitle><span id="home-quick">{t("바로 가기")}</span></SectionTitle>
            <nav aria-labelledby="home-quick" className="no-scrollbar -mx-5 grid auto-cols-max grid-flow-col grid-rows-2 gap-x-2 overflow-x-auto px-5">
              {quick.map((l) => <ChipLink key={l.href} href={l.href} icon={l.emoji}>{t(l.label)}</ChipLink>)}
            </nav>
          </section>

          {feed.data && feed.data.recommended.length > 1 && (
            <section aria-labelledby="home-more">
              <SectionTitle action={<MoreLink href="/search?sort=POPULAR" />}><span id="home-more">{t("더 골라 보기")}</span></SectionTitle>
              <FeedGrid items={feed.data.recommended.filter((x) => isAd(x) || (x.id !== featured?.id && hasPhoto(x))).slice(0, 6)} />
            </section>
          )}

          {feed.data && <V3Sections feed={feed.data} />}
        </>
      )}
    </Screen>
  );
}

/** 오늘의 추천 카드(DESIGN §12.2): 위 사진(16:10) + 왼쪽 아래 '추천' 배지 / 아래 판: 굵은 제목 + 한 줄 + "♥ 저장" */
function FeaturedCard({ r }: { r: RecipeCard }) {
  return (
    <div>
      {/* 잡지 표지처럼: 세로 사진 위 아래쪽 그라데이션에 머리말 + 명조 큰 제목 */}
      <Link href={`/recipes/${r.slug}`} className="sd-press relative block aspect-[4/5] overflow-hidden rounded-[18px]">
        <Cover src={r.coverUrl} alt="" category={r.category} iconSize={56} eager dish={r} />
        <span aria-hidden className="absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-black/80 via-black/35 to-transparent" />
        <span className="absolute right-3 top-3 flex flex-col items-end gap-1">
          {r.access !== "FREE" && <span className="on-photo rounded-full px-2.5 py-1 text-[12px] font-bold">{r.access === "PAID" ? t("유료") : t("구독")}</span>}
          {r.sponsor && <SponsorBadge sponsor={r.sponsor} overlay />}
        </span>
        <span className="absolute inset-x-0 bottom-0 p-5">
          <span className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.18em] text-[var(--gold)]"><span aria-hidden className="gold-rule" />{t("오늘의 추천")}</span>
          <span className="text-on-photo mt-3 line-clamp-2 block font-serif text-[32px] font-semibold leading-[1.15] tracking-[-0.025em]">{r.title}</span>
          <span className="mt-2 block truncate text-[14px] text-white/80">{oneLine(r)}</span>
        </span>
      </Link>
      <div className="mt-3 flex justify-end"><SavePill r={r} /></div>
    </div>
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

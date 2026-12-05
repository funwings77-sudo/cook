"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useEffect, useMemo, useState } from "react";
import type { Ingredient, Product, RecipeDetail, SafetyTag } from "@sotdam/shared";
import { safetyLabel, scaleGrams, won } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { errorKind, errorMessage, type ErrorKind } from "@/lib/errors";
import { useAsync } from "@/lib/hooks";
import { useCheckout } from "@/lib/checkout";
import { readCookProgress, readSavedIds, writeSavedIds } from "@/lib/storage";
import { country, flag, level, minutesText } from "@/lib/format";
import { Cover } from "@/components/Cover";
import { PaywallSheet } from "@/components/PaywallSheet";
import { Sheet } from "@/components/Sheet";
import { Headline, IconCircle, PrimaryButton, SecondaryButton, Tag, TimePill, TopBar } from "@/components/ui";
import { CardGridSkeleton, EmptyState, ErrorState, Skeleton } from "@/components/states";
import { FeedGrid } from "@/components/FeedGrid";
import { ChatIcon, CheckIcon, ChevronDown, HeartIcon, LockIcon, MinusIcon, PlayIcon, PlusIcon, ShareIcon, ShieldIcon, StarIcon } from "@/components/Icons";
import { ReportButton } from "@/components/ReportSheet";
import { CollectionsSheet, NoteEditor, NutritionCard, RecipeBadges, SubstituteSheet, amountFor, canShowGrams, type UnitMode } from "./RecipeExtras";
import { CookReviews } from "./CookReviews";
import { FlavorChips, PairingsPanel, RecipeToolsPanel } from "./RecipeV4";
import { CouponChips, SponsorBadge } from "@/components/v4ui";

const QUALIFIED_MS = 30_000;

export function RecipeView({ slug, initial, initialError }: { slug: string; initial: RecipeDetail | null; initialError: ErrorKind | null }) {
  const { token, ready } = useAuth();
  // 로그인했으면 토큰을 붙여 다시 받아서 구독·성인 여부를 반영한다. 서버 렌더가 실패했을 때도 다시 받는다.
  const refetch = ready && (!!token || !initial);
  const live = useAsync(() => api.recipes.get(slug), [slug, token], refetch);
  const recipe = live.data ?? initial;

  if (!recipe) {
    if (live.loading || !ready) return <RecipeSkeleton />;
    const kind = live.error ? errorKind(live.error) : initialError;
    return (
      <main className="px-[18px] pb-32 pt-3">
        <TopBar title="레시피" />
        <div className="mt-4">
          {kind === "adult" ? (
            <EmptyState emoji="🔞" title="성인 확인이 필요한 레시피예요" body="술 빚기·담금주 레시피는 만 19세 이상 성인 확인을 한 사람만 볼 수 있어요."
              action={<Link href={token ? "/me#adult" : `/login?next=/recipes/${encodeURIComponent(slug)}`} className="inline-flex min-h-12 items-center rounded-[28px] bg-inverse px-6 font-bold text-inverse-fg">{token ? "성인 확인하기" : "로그인하기"}</Link>} />
          ) : kind === "notfound" ? (
            <EmptyState emoji="🍽️" title="레시피를 찾을 수 없어요" body="지워졌거나 주소가 바뀌었을 수 있어요." />
          ) : (
            <ErrorState error={live.error ?? new Error("offline")} onRetry={live.reload} />
          )}
        </div>
      </main>
    );
  }
  return <RecipeBody recipe={recipe} onChanged={live.reload} key={`${recipe.id}-${recipe.locked}`} />;
}

function RecipeSkeleton() {
  return (
    <div aria-busy="true" aria-label="레시피를 불러오는 중이에요" className="space-y-3 px-[18px] pt-3">
      <TopBar title="레시피" />
      <Skeleton className="aspect-[5/4] rounded-[28px]" />
      <Skeleton className="h-9 w-2/3 rounded-full" />
      <Skeleton className="h-20" />
      <Skeleton className="h-48" />
    </div>
  );
}

/** 두 톤 제목용으로 이름을 나눈다: 공백이 있으면 마지막 낱말(긴 이름은 뒤쪽 절반)을 굵게. */
export function splitTitle(t: string): { soft?: string; strong: string } {
  const w = t.trim().split(/\s+/);
  if (w.length < 2) return { strong: t };
  const cut = w.length >= 4 ? Math.ceil(w.length / 2) : w.length - 1;
  return { soft: w.slice(0, cut).join(" "), strong: w.slice(cut).join(" ") };
}

const EMOJI: [RegExp, string][] = [
  [/달걀|계란|egg/i, "🥚"], [/쌀|밥/, "🍚"], [/김치|배추/, "🥬"], [/양파/, "🧅"], [/마늘/, "🧄"], [/당근/, "🥕"], [/감자/, "🥔"],
  [/고추|파프리카/, "🌶️"], [/토마토/, "🍅"], [/버섯/, "🍄"], [/돼지|삼겹|베이컨|햄/, "🥓"], [/소고기|쇠고기|고기/, "🥩"], [/닭/, "🍗"],
  [/새우/, "🦐"], [/생선|연어|고등어|참치/, "🐟"], [/두부/, "🧈"], [/버터/, "🧈"], [/우유|크림/, "🥛"], [/치즈/, "🧀"],
  [/밀가루|가루|효모|이스트/, "🌾"], [/설탕|꿀|시럽/, "🍯"], [/소금/, "🧂"], [/기름|오일/, "🫒"], [/레몬|라임/, "🍋"], [/사과/, "🍎"],
  [/파|부추|허브|바질|잎/, "🌿"], [/물/, "💧"], [/간장|된장|고추장|장|소스|식초/, "🥣"], [/면|국수|파스타/, "🍝"], [/누룩|술|막걸리/, "🍶"],
];
/** 재료 원형 썸네일: 재료 사진이 없어서 이름에 맞는 그림 글자, 없으면 첫 글자 */
function ingredientEmoji(name: string) {
  return EMOJI.find(([re]) => re.test(name))?.[1] ?? name.slice(0, 1);
}

function matchesPantry(name: string, pantry: string[]) {
  return pantry.some((p) => p && (name.includes(p) || p.includes(name)));
}

function RecipeBody({ recipe: r, onChanged }: { recipe: RecipeDetail; onChanged: () => void }) {
  const router = useRouter();
  const { user, token } = useAuth();
  const [servings, setServings] = useState(r.servings);
  const [paywall, setPaywall] = useState(false);
  const [tipOpen, setTipOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [unitMode, setUnitMode] = useState<UnitMode>(user?.unit === "METRIC" ? "METRIC" : "HOUSEHOLD");
  const [subFor, setSubFor] = useState<string | null>(null);
  const [boxOpen, setBoxOpen] = useState(false);
  const [shopBusy, setShopBusy] = useState(false);
  const gramsOk = useMemo(() => canShowGrams(r.ingredients), [r.ingredients]);
  useEffect(() => setSaved(readSavedIds().includes(r.id)), [r.id]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 3000); return () => clearTimeout(t); }, [toast]);

  const pantry = useAsync(() => api.pantry.get(), [user?.id], !!user);
  const pantryItems = pantry.data ?? [];
  const hasSponsored = r.ingredients.some((i) => i.sponsoredProductId);
  const products = useAsync(() => api.commerce.products({ recipeId: r.id }), [r.id], hasSponsored);
  const productById = useMemo(() => {
    const m = new Map<number, Product>();
    for (const p of products.data ?? []) if (!p.adultOnly || user?.adultVerified) m.set(p.id, p);
    return m;
  }, [products.data, user?.adultVerified]);

  // 30초 이상 화면을 보고 있으면 '제대로 본 것'으로 기록(크리에이터 배분 근거). 로그인했을 때만.
  useEffect(() => {
    if (!token) return;
    let visibleMs = 0, sent = false;
    const iv = setInterval(() => {
      if (document.visibilityState !== "visible" || sent) return;
      visibleMs += 1000;
      if (visibleMs >= QUALIFIED_MS) {
        sent = true;
        void api.recipes.event(r.id, "QUALIFIED_VIEW", { dwellMs: visibleMs }).catch(() => undefined);
        clearInterval(iv);
      }
    }, 1000);
    return () => clearInterval(iv);
  }, [r.id, token]);

  const safety = useMemo(() => {
    const s = new Set<SafetyTag>();
    r.steps.forEach((st) => st.safety.forEach((t) => s.add(t)));
    return [...s];
  }, [r.steps]);
  const isLiquor = r.adultOnly || safety.includes("ALCOHOL");
  const [progress, setProgress] = useState<ReturnType<typeof readCookProgress>>(null);
  useEffect(() => setProgress(readCookProgress(r.slug)), [r.slug]);

  async function toggleSave() {
    if (!user) { router.push(`/login?next=/recipes/${r.slug}`); return; }
    const next = !saved;
    setSaved(next);
    try {
      if (next) await api.recipes.save(r.id); else await api.recipes.unsave(r.id);
      const ids = readSavedIds().filter((x) => x !== r.id);
      writeSavedIds(next ? [...ids, r.id] : ids);
      setToast(next ? "저장했어요. 내 주방에서 볼 수 있어요." : "저장을 뺐어요.");
    } catch (e) { setSaved(!next); setToast(errorMessage(e)); }
  }

  /** 장보기에 담기: 서버 장보기 목록에 이 레시피 재료를 넣는다(같은 재료는 합치고, 냉장고에 있는 건 뺀다). */
  async function addToShoppingList() {
    if (!user) { router.push(`/login?next=/recipes/${r.slug}`); return; }
    setShopBusy(true);
    try {
      const list = await api.shopping.fromRecipe({ recipeId: r.id, servings, skipPantry: true });
      const n = list.items.filter((i) => !i.checked && i.recipes.some((x) => x.id === r.id)).length;
      setToast(n ? `장보기에 ${n}개 담았어요. 냉장고에 있는 건 뺐어요.` : "냉장고에 다 있어서 담을 게 없어요.");
    } catch (e) {
      if (errorKind(e) === "unauthorized") router.push(`/login?next=/recipes/${r.slug}`);
      else setToast(errorMessage(e));
    } finally { setShopBusy(false); }
  }
  function openBoxes() {
    if (!user) { router.push(`/login?next=/recipes/${r.slug}`); return; }
    setBoxOpen(true);
  }

  const steps = r.locked ? r.steps.slice(0, 2) : r.steps;
  const title = splitTitle(r.title);
  async function share() {
    const url = typeof window !== "undefined" ? window.location.href : "";
    try {
      if (navigator.share) await navigator.share({ title: r.title, url });
      else { await navigator.clipboard.writeText(url); setToast("주소를 복사했어요."); }
    } catch { /* 공유를 닫았을 때 */ }
  }

  return (
    <article className="px-[18px] pb-40">
      <TopBar title="레시피" right={<>
        <IconCircle label={saved ? "저장 빼기" : "저장하기"} pressed={saved} onClick={toggleSave}><HeartIcon size={22} filled={saved} /></IconCircle>
        <IconCircle label="공유하기" onClick={share}><ShareIcon size={21} /></IconCircle>
      </>} />

      {/* 사진 카드 + 크리에이터 띠 */}
      <div className="relative mt-2 overflow-hidden rounded-[28px] border-4 border-white/60 shadow-soft dark:border-white/10">
        <div className="relative aspect-[5/4]">
          <Cover src={r.coverUrl} alt={r.title} category={r.category} iconSize={72} />
        </div>
        <div className="absolute inset-x-3 top-3 flex items-start justify-between gap-2">
          <TimePill minutes={r.minutes} />
          {(r.rating > 0 || (r.cookPhotoCount ?? 0) > 0) && (
            <span className="inline-flex min-h-9 items-center gap-1 rounded-full bg-white/95 px-3 text-[13px] font-bold text-ink">
              {r.rating > 0 ? <><StarIcon size={14} filled className="text-saffron" /> {r.rating.toFixed(1)}</> : <>📷 인증 {r.cookPhotoCount}</>}
            </span>
          )}
        </div>
        <div className="absolute inset-x-3 bottom-3 flex items-center gap-2 rounded-full bg-white/95 p-1.5 text-ink">
          <Link href={`/creators/${encodeURIComponent(r.creator.handle)}`} className="flex min-h-12 min-w-0 flex-1 items-center gap-2.5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-sage font-bold text-white">
              {r.creator.avatarUrl ? <Cover src={r.creator.avatarUrl} alt="" iconSize={18} /> : r.creator.displayName.slice(0, 1)}
            </span>
            <span className="min-w-0 leading-tight">
              <span className="block truncate text-[15px] font-bold">{r.creator.displayName}{r.creator.verified ? " ✓" : ""}</span>
              <span className="block truncate text-[12px] text-[#4d5559]">{r.creator.kind === "BUSINESS" ? "브랜드 크리에이터" : "크리에이터"}{r.cookPhotoCount ? ` · 인증 ${r.cookPhotoCount}` : ""}</span>
            </span>
          </Link>
          <a href="#cooks" aria-label="만든 사람들의 인증·질문 보기" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-black/5"><ChatIcon size={20} /></a>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Tag><span aria-hidden>{flag(r.country)}</span> {country(r.country)}</Tag>
        {r.region && <Link href={`/search?mode=country&country=${encodeURIComponent(r.country)}&region=${encodeURIComponent(r.region)}`} className="glass inline-flex min-h-8 items-center gap-1 rounded-full px-3 py-0.5 text-[13px] font-semibold">📍 {r.region}</Link>}
        {r.sponsor && <SponsorBadge sponsor={r.sponsor} />}
        {r.verified && <Tag><ShieldIcon size={14} /> 전문가 검수</Tag>}
        {r.access !== "FREE" && <Tag><LockIcon size={14} /> {r.access === "PAID" && r.priceKrw ? `단품 ${won(r.priceKrw)}` : "구독 레시피"}</Tag>}
      </div>

      <Headline className="mt-3" soft={title.soft} strong={title.strong} />

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Tag>{level(r.level)}</Tag>
        <Tag>{servings}인분</Tag>
        <Tag>{minutesText(r.minutes)}</Tag>
        {r.rating > 0 && <Tag><StarIcon size={13} /> {r.rating.toFixed(1)}</Tag>}
      </div>
      {r.summary && <p className="mt-3 text-[15px] leading-relaxed text-muted">{r.summary}</p>}
      <RecipeBadges r={r} />
      <FlavorChips flavors={r.flavors} className="mt-2" />

      {/* 재료 원형 썸네일 줄 */}
      {r.ingredients.length > 0 && (
        <ul aria-label="재료 한눈에 보기" className="no-scrollbar -mx-[18px] mt-5 flex gap-3 overflow-x-auto px-[18px] pb-1">
          {r.ingredients.map((ing, i) => {
            const have = matchesPantry(ing.name, pantryItems);
            const circle = (
              <>
                <span className={`glass relative flex h-16 w-16 items-center justify-center rounded-full text-[22px] font-bold shadow-soft ${have ? "ring-2 ring-olive dark:ring-ok" : ""}`}>
                  <span aria-hidden>{ingredientEmoji(ing.name)}</span>
                  {have && <span className="absolute -right-0.5 -top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-olive text-white"><CheckIcon size={12} strokeWidth={3} /></span>}
                </span>
                <span className="mt-1 block w-16 truncate text-center text-[12px] font-semibold">{ing.name}</span>
              </>
            );
            return (
              <li key={i} className="shrink-0">
                {ing.ingredientSlug
                  ? <Link href={`/ingredients/${encodeURIComponent(ing.ingredientSlug)}`} className="block" aria-label={`${ing.name}${have ? ", 가진 재료" : ""}`}>{circle}</Link>
                  : <span className="block" aria-label={`${ing.name}${have ? ", 가진 재료" : ""}`}>{circle}</span>}
              </li>
            );
          })}
        </ul>
      )}

      <NutritionCard r={r} />

      {/* 안전 안내(토마토색은 여기만) */}
      {(safety.length > 0 || isLiquor) && (
        <ul className="mt-4 space-y-2" aria-label="안전 안내">
          {safety.map((t) => <SafetyStrip key={t} text={safetyLabel[t]} />)}
          {isLiquor && <SafetyStrip text="판매하려면 주류 제조면허가 필요해요. 식약처 안전 수칙을 지켜요." link />}
        </ul>
      )}

      {/* 재료 */}
      <section className="glass mt-6 rounded-[28px] p-4 shadow-soft" aria-labelledby="ing-title">
        <div className="flex items-center justify-between gap-2">
          <h2 id="ing-title" className="text-[19px] font-extrabold">재료</h2>
          <div className="flex items-center gap-1 rounded-full bg-glass-strong p-0.5" role="group" aria-label="인분">
            <button type="button" aria-label="1인분 줄이기" disabled={servings <= 1} onClick={() => setServings((s) => Math.max(1, s - 1))} className="flex h-12 w-12 items-center justify-center rounded-full disabled:opacity-30"><MinusIcon size={18} /></button>
            <span className="min-w-12 text-center text-[15px] font-extrabold" aria-live="polite">{servings}인분</span>
            <button type="button" aria-label="1인분 늘리기" disabled={servings >= 20} onClick={() => setServings((s) => Math.min(20, s + 1))} className="flex h-12 w-12 items-center justify-center rounded-full disabled:opacity-30"><PlusIcon size={18} /></button>
          </div>
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          {gramsOk ? (
            <div className="flex rounded-full bg-glass-strong p-0.5" role="group" aria-label="단위">
              {(["HOUSEHOLD", "METRIC"] as UnitMode[]).map((m) => (
                <button key={m} type="button" aria-pressed={unitMode === m} onClick={() => setUnitMode(m)}
                  className={`min-h-12 rounded-full px-4 text-[14px] font-bold ${unitMode === m ? "bg-inverse text-inverse-fg" : "text-muted"}`}>{m === "HOUSEHOLD" ? "컵·숟가락" : "g"}</button>
              ))}
            </div>
          ) : <span />}
          {user && pantryItems.length > 0 && (
            <span className="text-[13px] font-semibold text-olive dark:text-ok">{r.ingredients.length}개 중 {r.ingredients.filter((i) => matchesPantry(i.name, pantryItems)).length}개 있어요</span>
          )}
        </div>
        <ul className="mt-2 divide-y divide-line">
          {r.ingredients.map((ing, i) => {
            const have = matchesPantry(ing.name, pantryItems);
            const sp = ing.sponsoredProductId ? productById.get(ing.sponsoredProductId) : undefined;
            return (
              <li key={i} className="py-2.5">
                <div className="flex items-center gap-3">
                  <span aria-label={have ? "가진 재료" : undefined}
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${have ? "bg-olive text-white" : "border border-hair"}`}>
                    {have && <CheckIcon size={14} strokeWidth={3} />}
                  </span>
                  <span className="min-w-0 flex-1 text-[16px]">
                    {ing.ingredientSlug ? <Link href={`/ingredients/${encodeURIComponent(ing.ingredientSlug)}`} className="underline decoration-hair underline-offset-4 hover:decoration-fg">{ing.name}</Link> : ing.name}
                    {ing.note && <span className="ml-1 text-[13px] text-muted">({ing.note})</span>}
                  </span>
                  <span className="text-[15px] font-semibold">{amountFor(ing, r.servings, servings, unitMode)}</span>
                  <button type="button" onClick={() => setSubFor(ing.name)} aria-label={`${ing.name} 대신 쓸 재료`} className="-mr-2 min-h-12 min-w-12 rounded-full px-1 text-[13px] font-semibold text-muted hover:text-fg">대체</button>
                </div>
                {sp && (
                  <Link href={`/shop/${sp.id}`} className="ml-9 mt-2 flex items-center gap-3 rounded-[18px] bg-glass-strong p-2">
                    <span className="h-12 w-12 shrink-0 overflow-hidden rounded-[12px]"><Cover src={sp.imageUrl} alt={sp.title} iconSize={20} /></span>
                    <span className="flex-1">
                      <span className="block text-[12px] font-bold text-muted">광고·추천 제품</span>
                      <span className="block text-[14px] font-semibold leading-snug">{sp.title}</span>
                    </span>
                    <span className="text-[14px] font-bold">{won(sp.priceKrw)}</span>
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <SecondaryButton onClick={addToShoppingList} disabled={shopBusy}>{shopBusy ? "담는 중…" : "🛒 장보기에 담기"}</SecondaryButton>
          <SecondaryButton onClick={openBoxes}>📦 박스에 담기</SecondaryButton>
        </div>
        {user && <Link href="/shopping" className="mt-1 inline-flex min-h-12 items-center text-[14px] font-semibold text-muted underline">장보기 목록 보기</Link>}
        <CouponChips recipeId={r.id} title="재료 할인 쿠폰" className="mt-3" />
      </section>

      {/* 만드는 순서 카드 */}
      <section className="mt-8" aria-labelledby="steps-title">
        <h2 id="steps-title" className="text-[19px] font-extrabold">만드는 순서 <span className="text-[14px] font-semibold text-muted">{r.locked ? "앞 2단계 미리 보기" : `${r.steps.length}단계`}</span></h2>
        <ol className="mt-3 space-y-2.5">
          {steps.map((s) => (
            <li key={s.order} className="glass flex gap-3 rounded-[22px] p-3 shadow-soft">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-glass-strong text-[15px] font-extrabold">{String(s.order).padStart(2, "0")}</span>
              <div className="min-w-0 flex-1 py-1">
                <p className="text-[16px]">{s.text}</p>
                {s.timerSeconds ? <p className="mt-0.5 text-[13px] text-muted">⏱ {s.timerLabel ?? "타이머"} {minutesText(Math.max(1, Math.round(s.timerSeconds / 60)))}</p> : null}
                {s.safety.length > 0 && <p className="mt-1 flex items-center gap-1.5 text-[13px] font-semibold"><span aria-hidden className="h-2 w-2 shrink-0 rounded-full bg-tomato" />{s.safety.map((t) => safetyLabel[t]).join(" ")}</p>}
              </div>
            </li>
          ))}
        </ol>
        {r.locked && (
          <button type="button" onClick={() => setPaywall(true)} className="glass mt-3 flex w-full items-center gap-4 rounded-[22px] p-4 text-left">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-glass-strong"><LockIcon /></span>
            <span className="flex-1">
              <span className="block font-bold">나머지 단계는 잠겨 있어요</span>
              <span className="block text-[14px] text-muted">{r.access === "PAID" && r.priceKrw ? `구독하거나 ${won(r.priceKrw)}에 이 레시피만 살 수 있어요.` : "구독하면 모든 단계를 볼 수 있어요."}</span>
            </span>
          </button>
        )}
      </section>

        <RecipeToolsPanel recipe={r} />

        <PairingsPanel recipe={r} />

        {/* 자세히 보기 */}
        {(r.advanced && Object.keys(r.advanced).length > 0) || r.ingredients.some((i) => i.grams) || r.sources.length > 0 ? (
          <details className="glass group mt-6 rounded-[28px]">
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between px-5 font-bold">
              자세히 보기 <ChevronDown className="transition-transform group-open:rotate-180" />
            </summary>
            <div className="space-y-5 px-5 pb-5 text-[15px]">
              {r.advanced && Object.keys(r.advanced).length > 0 && (
                <div>
                  <h3 className="font-bold">전문 정보</h3>
                  <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
                    {Object.entries(r.advanced).map(([k, v]) => (<Fragment key={k}><dt className="text-muted">{k}</dt><dd>{v}</dd></Fragment>))}
                  </dl>
                </div>
              )}
              {r.ingredients.some((i) => i.grams) && (
                <div>
                  <h3 className="font-bold">무게로 보기 ({servings}인분)</h3>
                  <ul className="mt-2 space-y-0.5">
                    {r.ingredients.filter((i) => i.grams).map((i, n) => <li key={n}>{i.name} {scaleGrams(i.grams!, r.servings, servings)}g</li>)}
                  </ul>
                </div>
              )}
              {r.sources.length > 0 && (
                <div>
                  <h3 className="font-bold">출처·라이선스</h3>
                  <ul className="mt-2 list-disc space-y-0.5 pl-5">{r.sources.map((s, i) => <li key={i}>{s}</li>)}</ul>
                </div>
              )}
            </div>
          </details>
        ) : null}

        {/* 크리에이터 응원 — 차분하게 */}
        <div className="glass mt-6 flex items-center gap-3 rounded-[28px] p-4 shadow-soft">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-stone text-lg font-bold">
            {r.creator.avatarUrl ? <Cover src={r.creator.avatarUrl} alt="" iconSize={18} /> : r.creator.displayName.slice(0, 1)}
          </span>
          <div className="flex-1">
            <p className="font-bold">{r.creator.displayName}</p>
            <p className="text-[13px] text-muted">맛있었다면 응원을 보내 봐요.</p>
          </div>
          <SecondaryButton onClick={() => setTipOpen(true)}>응원하기</SecondaryButton>
        </div>

        <NoteEditor recipeId={r.id} />

        <CookReviews recipe={r} onToast={setToast} />

        <Similar recipeId={r.id} />

        <div className="mt-6 flex justify-end"><ReportButton targetType="RECIPE" targetId={r.id} label="이 레시피 신고하기" /></div>

      {/* 떠 있는 '요리 시작' 알약(하단 탭 대신, DESIGN §10.4) */}
      <div className="in-col pointer-events-none fixed bottom-4 z-30 flex justify-center px-4" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
        <Link href={`/recipes/${r.slug}/cook`} className="shadow-tab pointer-events-auto flex h-16 items-center gap-3 rounded-full bg-sage py-1.5 pl-1.5 pr-7 text-[17px] font-bold text-on-sage ring-1 ring-black/10">
          <span className="flex h-[52px] w-[52px] items-center justify-center rounded-full bg-ink text-white"><PlayIcon size={22} /></span>
          {progress && !progress.done ? `${progress.step + 1}단계부터 이어서 하기` : "요리 시작"}
        </Link>
      </div>

      {toast && <div className="in-col pointer-events-none fixed bottom-[100px] z-40 flex justify-center px-4"><div role="status" className="anim-fade w-fit rounded-full bg-inverse px-5 py-3 text-[15px] font-semibold text-inverse-fg shadow-soft">{toast}</div></div>}

      <PaywallSheet open={paywall} onClose={() => setPaywall(false)}
        reason={`"${r.title}"의 나머지 단계를 보려면 구독하거나 이 레시피를 사야 해요. 사진, 재료, 앞 2단계는 무료로 볼 수 있어요.`}
        purchase={r.access === "PAID" && r.priceKrw ? { recipeId: r.id, priceKrw: r.priceKrw } : undefined}
        onPurchased={() => { setPaywall(false); onChanged(); }} />
      <TipSheet open={tipOpen} onClose={() => setTipOpen(false)} recipe={r} />
      <SubstituteSheet recipeId={r.id} ingredient={subFor} onClose={() => setSubFor(null)} />
      <CollectionsSheet open={boxOpen} onClose={() => setBoxOpen(false)} recipeId={r.id} onToast={setToast} />
    </article>
  );
}

function SafetyStrip({ text, link }: { text: string; link?: boolean }) {
  return (
    <li className="glass flex items-center gap-3 rounded-[18px] border-l-4 border-l-tomato px-4 py-3 text-[15px] font-semibold">
      <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full bg-tomato" />
      <span className="flex-1">{text}{link && <> <Link href="/safety" className="underline">안전 수칙 보기</Link></>}</span>
    </li>
  );
}


function TipSheet({ open, onClose, recipe }: { open: boolean; onClose: () => void; recipe: RecipeDetail }) {
  const { user } = useAuth();
  const checkout = useCheckout();
  const [amount, setAmount] = useState(3000);
  const [msg, setMsg] = useState<string | null>(null);
  async function send() {
    setMsg(null);
    await checkout.start({ kind: "TIP", targetId: recipe.id, amountKrw: amount }, {
      loggedIn: !!user,
      onDone: () => setMsg(`${recipe.creator.displayName}님에게 응원을 보냈어요. 고마워요!`),
    });
  }
  const busy = checkout.busy;
  return (
    <Sheet open={open} onClose={onClose} title={`${recipe.creator.displayName}님 응원하기`}>
      <p className="text-muted">보낸 응원은 크리에이터에게 대부분 전해져요.</p>
      <div className="mt-4 grid grid-cols-3 gap-2">
        {[1000, 3000, 5000].map((a) => (
          <button key={a} type="button" onClick={() => setAmount(a)} aria-pressed={amount === a}
            className={`min-h-14 rounded-full text-[16px] font-bold ${amount === a ? "bg-inverse text-inverse-fg" : "bg-stone"}`}>{won(a)}</button>
        ))}
      </div>
      <div className="mt-5"><PrimaryButton onClick={send} disabled={busy}>{busy ? "결제를 준비하는 중…" : `${won(amount)} 보내기`}</PrimaryButton></div>
      <p className="mt-2 text-center text-[13px] text-muted">결제 페이지에서 한 번 더 확인해요. 응원은 돌려받을 수 없어요.</p>
      {(msg || checkout.error) && <p role="status" className="mt-3 text-center">{msg ?? checkout.error}</p>}
    </Sheet>
  );
}

/** 이 레시피와 재료·분류·나라가 비슷한 레시피 4개. 못 불러오면 조용히 숨긴다. */
function Similar({ recipeId }: { recipeId: number }) {
  const q = useAsync(() => api.recipes.similar(recipeId, 4), [recipeId]);
  if (q.error || (q.data && !q.data.length)) return null;
  return (
    <section className="mt-10" aria-labelledby="similar-title">
      <h2 id="similar-title" className="mb-3 text-[19px] font-extrabold">비슷한 레시피</h2>
      {q.loading ? <CardGridSkeleton count={2} /> : <FeedGrid items={q.data ?? []} />}
    </section>
  );
}

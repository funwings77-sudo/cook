"use client";

import Link from "next/link";
import { Fragment, useEffect, useMemo, useState, type ReactNode } from "react";
import type { MealSlot, Product, RecipeDetail, SafetyTag } from "@sotdam/shared";
import { bodyLanguage, languageName, ingredientEmoji, safetyLabel, scaleGrams, serverWord, won, t, themeLabel, themeEmoji, coverLabel, coverNote, regionLabel, getLocale, intlLocale, withRecipeText, RECIPE_AUTO_TRANSLATE, stepScene, licenseLink, showsAsWritten, aiMade } from "@sotdam/shared";
import { api } from "@/lib/api";
import { askLogin } from "@/lib/askLogin";
import { useAuth } from "@/lib/auth";
import { markSaved, useSavedState } from "@/lib/saved";
import { errorKind, errorMessage, type ErrorKind } from "@/lib/errors";
import { useAsync } from "@/lib/hooks";
import { useCheckout } from "@/lib/checkout";
import { readCookProgress, readJson, writeJson } from "@/lib/storage";
import { country, flag, level, minutesText } from "@/lib/format";
import { StepScenePanels } from "@/components/StepScene";
import { Cover } from "@/components/Cover";
import { PaywallSheet } from "@/components/PaywallSheet";
import { Sheet } from "@/components/Sheet";
import { CheckBox, Chip, IconCircle, PrimaryButton, SecondaryButton, TimePill, TopBar, buttonCls } from "@/components/ui";
import { BackCircle } from "@/components/TopBar";
import { ShareSheet } from "@/components/ShareSheet";
import { AiHelperSheet, type HelperTopic } from "@/components/AiHelper";
import { MEAL_SLOTS, langLabel, mealSlotLabel } from "@/lib/labels";
import { CardGridSkeleton, EmptyState, ErrorState, Skeleton } from "@/components/states";
import { FeedGrid } from "@/components/FeedGrid";
import { HomeIcon, BulbIcon, CartIcon, ChevronDown, ChevronRight, ClockIcon, HeartIcon, LockIcon, MinusIcon, PlayIcon, PlusIcon, ShareIcon, ShieldIcon, SparkleIcon, StarIcon, SwapIcon } from "@/components/Icons";
import { ReportButton } from "@/components/ReportSheet";
import { CollectionsSheet, LocalSwaps, NoteEditor, NutritionCard, RecipeBadges, SubstituteSheet, amountFor, canShowGrams, type UnitMode } from "./RecipeExtras";
import { CookReviews } from "./CookReviews";
import { OldMeasuresCard } from "@/components/OldMeasuresCard";
import { Practice } from "@/components/play/Practice";
import { FlavorChips, IngredientGuidesPanel, PairingsPanel, RecipeToolsPanel } from "./RecipeV4";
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
      <main className="px-5 pb-32 pt-3">
        <TopBar title={t("레시피")} />
        <div className="mt-4">
          {kind === "adult" ? (
            <EmptyState emoji="🔞" title={t("성인 확인이 필요한 레시피예요")} body={t("술 빚기·담금주 레시피는 만 19세 이상 성인 확인을 한 사람만 볼 수 있어요.")}
              action={<Link href={token ? "/me#adult" : `/login?next=/recipes/${encodeURIComponent(slug)}`} className="inline-flex min-h-12 items-center rounded-full bg-sage px-6 font-bold text-on-sage">{token ? t("성인 확인하기") : t("로그인하기")}</Link>} />
          ) : kind === "notfound" ? (
            <EmptyState emoji="🍽️" title={t("레시피를 찾을 수 없어요")} body={t("지워졌거나 주소가 바뀌었을 수 있어요.")} />
          ) : (
            <ErrorState error={live.error ?? new Error("offline")} onRetry={live.reload} />
          )}
        </div>
      </main>
    );
  }
  return <RecipeBody recipe={recipe} onChanged={live.reload} key={`${recipe.id}-${recipe.locked}`} />;
}

/** 사진 위 왼쪽: 뒤로 + 홈 */
function PhotoBack() {
  return (
    <div className="flex gap-2">
      <BackCircle photo fallback="/" />
      <IconCircle photo label={t("홈")} href="/"><HomeIcon size={21} /></IconCircle>
    </div>
  );
}

function RecipeSkeleton() {
  return (
    <div aria-busy="true" aria-label={t("레시피를 불러오는 중이에요")}>
      <div className="relative h-[42vh] max-h-[440px] min-h-[280px] bg-[var(--photo-placeholder)]">
        <div className="absolute left-[18px] top-3"><PhotoBack /></div>
      </div>
      <div className="space-y-3 px-5 pt-4">
        <div className="flex gap-2"><Skeleton className="h-12 w-28 rounded-full" /><Skeleton className="h-12 w-32 rounded-full" /><Skeleton className="h-12 w-28 rounded-full" /></div>
        <Skeleton className="h-8 w-2/3 rounded-full" />
        <Skeleton className="h-48" />
      </div>
    </div>
  );
}

/** 두 톤 제목용으로 이름을 나눈다: 공백이 있으면 마지막 낱말(긴 이름은 뒤쪽 절반)을 굵게. */
export function splitTitle(title: string): { soft?: string; strong: string } {
  const w = title.trim().split(/\s+/);
  if (w.length < 2) return { strong: title };
  const cut = w.length >= 4 ? Math.ceil(w.length / 2) : w.length - 1;
  return { soft: w.slice(0, cut).join(" "), strong: w.slice(cut).join(" ") };
}

function matchesPantry(name: string, pantry: string[]) {
  return pantry.some((p) => p && (name.includes(p) || p.includes(name)));
}

function RecipeBody({ recipe: base, onChanged }: { recipe: RecipeDetail; onChanged: () => void }) {
  // 화면 언어가 한국어가 아니면 레시피 내용(제목·설명·재료·단계·팁·크리에이터 이름)도 그 언어로(AI 번역, 한 번 만들면 서버가 다시 쓴다)
  const loc = getLocale();
  const wantText = RECIPE_AUTO_TRANSLATE && loc !== "ko" && !base.locked;
  const tr = useAsync(() => api.recipes.text(base.id, loc), [base.id, loc], wantText);
  const [showOriginal, setShowOriginal] = useState(false);
  const r = wantText && !showOriginal ? withRecipeText(base, tr.data) : base;
  const { user, token, ready } = useAuth();
  const [servings, setServings] = useState(r.servings);
  const [paywall, setPaywall] = useState(false);
  const [tipOpen, setTipOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [saved, setSaved] = useSavedState(r.id);
  const [unitMode, setUnitMode] = useState<UnitMode>(user?.unit === "METRIC" ? "METRIC" : "HOUSEHOLD");
  const [subFor, setSubFor] = useState<string | null>(null);
  const [boxOpen, setBoxOpen] = useState(false);
  const [shopBusy, setShopBusy] = useState(false);
  const [helperOpen, setHelperOpen] = useState(false);
  const [helperTopic, setHelperTopic] = useState<HelperTopic | null>(null);
  const [planOpen, setPlanOpen] = useState(false);
  const [descOpen, setDescOpen] = useState(false);
  const doneAt = useDoneAt(r.minutes);
  // 재료 체크(준비했어요): 레시피마다 이 기기에 저장
  const checkKey = `ingChecks.${r.slug}`;
  const [checks, setChecks] = useState<number[]>([]);
  useEffect(() => setChecks(readJson<number[]>(checkKey, [])), [checkKey]);
  const gramsOk = useMemo(() => canShowGrams(r.ingredients), [r.ingredients]);
  useEffect(() => { if (!toast) return; const tm = setTimeout(() => setToast(null), 3000); return () => clearTimeout(tm); }, [toast]);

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
    r.steps.forEach((st) => st.safety.forEach((tag) => s.add(tag)));
    return [...s];
  }, [r.steps]);
  const isLiquor = r.adultOnly || safety.includes("ALCOHOL");
  const [progress, setProgress] = useState<ReturnType<typeof readCookProgress>>(null);
  useEffect(() => setProgress(readCookProgress(r.slug)), [r.slug]);

  /** 아래 막대의 하트: 찜 켜고 끄기 → 나 > 찜목록에 넣고 뺀다. */
  async function toggleSave() {
    if (!ready) return;
    if (!user) { askLogin(); return; }
    const next = !saved;
    setSaved(next);
    try {
      if (next) await api.recipes.save(r.id); else await api.recipes.unsave(r.id);
      markSaved(r.id, next);
      window.alert(next ? t("찜했어요.") : t("찜 해제하였어요."));
    } catch (e) {
      setSaved(!next);
      if (errorKind(e) === "unauthorized") askLogin(); else setToast(errorMessage(e));
    }
  }

  /** 장보기에 담기: 서버 장보기 목록에 이 레시피 재료를 넣는다(같은 재료는 합치고, 냉장고에 있는 건 뺀다). */
  async function addToShoppingList() {
    if (!user) { askLogin(); return; }
    setShopBusy(true);
    try {
      const list = await api.shopping.fromRecipe({ recipeId: r.id, servings, skipPantry: true });
      const n = list.items.filter((i) => !i.checked && i.recipes.some((x) => x.id === r.id)).length;
      setToast(n ? t("장보기에 {n}개 담았어요. 냉장고에 있는 건 뺐어요.", { n }) : t("냉장고에 다 있어서 담을 게 없어요."));
    } catch (e) {
      if (errorKind(e) === "unauthorized") askLogin();
      else setToast(errorMessage(e));
    } finally { setShopBusy(false); }
  }
  function openBoxes() {
    if (!user) { askLogin(); return; }
    setBoxOpen(true);
  }

  const steps = r.locked ? r.steps.slice(0, 2) : r.steps;
  const real = showsAsWritten(r); // 실물 레시피 · 사람이 단계 사진을 올린 레시피: 번호 · 글 · 실제 단계 사진을 한눈에(DESIGN §22.1)
  const scenes = real ? [] : steps.map((s, i) => stepScene(s.text, r.ingredients, steps.slice(0, i).map((x) => x.text)));
  // 공유 시트(X · Facebook · 카카오톡 · LINE · Instagram · URL 복사). 주소는 쿼리 없는 레시피 주소
  const [shareOpen, setShareOpen] = useState(false);
  function share() { setShareOpen(true); }
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const shareTarget = {
    url: `${origin}/recipes/${r.slug}`,
    title: r.title,
    text: r.summary || undefined,
    imageUrl: r.coverUrl ? (r.coverUrl.startsWith("http") ? r.coverUrl : `${origin}${r.coverUrl}`) : null,
  };

  const haveN = r.ingredients.filter((i) => matchesPantry(i.name, pantryItems)).length;
  const source = r.source;
  const isSystem = r.creator.kind === "SYSTEM";
  function openHelper(topic: HelperTopic | null) { setHelperTopic(topic); setHelperOpen(true); }
  function openPlan() {
    if (!user) { askLogin(); return; }
    setPlanOpen(true);
  }
  // 요리 모드를 열기만 하고 1단계에서 나간 기록은 '이어서 하기'가 아니라 처음 시작으로 본다
  const resumable = !!progress && !progress.done && progress.step > 0;
  const startLabel = resumable ? t("{n}단계부터 이어서 하기", { n: progress!.step + 1 }) : t("요리 시작");

  const bodyLang = bodyLanguage(base); // 번역하지 않은 원문 레시피면 그 원문의 말
  const raw = bodyLang !== "ko";
  const o = r.original;
  const origIng = o && o.ingredients.length === r.ingredients.length ? o.ingredients : null;
  const origSteps = o && o.steps.length === r.steps.length ? o.steps : null;
  const kcal = r.officialKcal ?? r.perServing?.kcal ?? (r.nutrition ? Math.round(r.nutrition.kcal / Math.max(1, r.servings)) : undefined);
  const kcalOfficial = r.officialKcal !== undefined;
  const toggleCheck = (i: number) => setChecks((c) => { const n = c.includes(i) ? c.filter((x) => x !== i) : [...c, i]; writeJson(checkKey, n); return n; });

  return (
    <article className="pb-36">
      {/* 음식 사진이 주인공(DESIGN §20.3): 위쪽 가득(약 56%), 어두운 막 없이 — 뒤로·공유 원, 오른쪽 아래 시간 배지 */}
      <header className="relative h-[56vh] max-h-[540px] min-h-[320px] w-full overflow-hidden">
        <Cover src={r.coverUrl} alt={r.title} category={r.category} iconSize={84} eager dish={r} />
        <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/25 to-transparent" />
        <div className="absolute inset-x-0 top-0 flex items-center justify-between px-5 pt-3" style={{ paddingTop: "max(12px, env(safe-area-inset-top))" }}>
          <PhotoBack />
          <div className="flex gap-2">
            <IconCircle photo label={t("공유하기")} onClick={share}><ShareIcon size={21} /></IconCircle>
          </div>
        </div>
        <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 px-5 pb-10">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-[13px] font-bold">
            {r.sponsor && <SponsorBadge sponsor={r.sponsor} overlay />}
            {r.verified && <span className="on-photo inline-flex min-h-7 items-center gap-1 rounded-full px-2.5"><ShieldIcon size={13} /> {t("전문가 검수")}</span>}
            {source?.coverCredit && <span className="on-photo inline-flex min-h-7 items-center rounded-full px-2.5">{coverLabel(source.coverCredit, t)}</span>}
            {r.access !== "FREE" && <span className="on-photo inline-flex min-h-7 items-center gap-1 rounded-full px-2.5"><LockIcon size={13} /> {r.access === "PAID" && r.priceKrw ? t("단품 {price}", { price: won(r.priceKrw) }) : t("구독 레시피")}</span>}
          </div>
          <TimePill minutes={r.minutes} className="shrink-0" />
        </div>
      </header>

      {/* 사진 위로 올라오는 시트(DESIGN §17.5): 둥근 위 모서리 */}
      <div className="relative z-10 -mt-7 rounded-t-[28px] bg-[var(--sd-color-bg-layer-default)] px-5 pt-3">
      {wantText && (
        <p className="mt-3 flex flex-wrap items-center gap-x-2 text-[13px] text-muted" aria-live="polite">
          {tr.loading ? t("레시피를 이 언어로 옮기는 중이에요…")
            : tr.data?.source === "AI" ? <>
                <span className="rounded-full border px-2 py-0.5 font-bold">{showOriginal ? t("원문(한국어)") : t("AI 번역")}</span>
                <button type="button" className="min-h-8 font-semibold underline" onClick={() => setShowOriginal((v) => !v)}>
                  {showOriginal ? t("번역으로 보기") : t("원문 보기")}
                </button>
              </>
            : t("지금은 이 언어로 옮기지 못해 한국어로 보여요")}
        </p>
      )}
      <h1 className="mt-4 text-[30px] font-extrabold leading-[1.25] tracking-[-0.035em]" lang={r === base ? bodyLang : loc} dir="auto">{r.title}</h1>
      <p className="mt-1 text-[14px] text-muted">
        {/* 원래 이름이 있으면 나라 옆에 함께. 나라를 정하지 않은 요리(ZZ)는 '기타' 대신 원래 이름만 */}
        {!(o?.title && r.country === "ZZ") && <><span aria-hidden>{flag(r.country)}</span> {country(r.country)}{r.region ? ` · ${regionLabel(r.region)}` : ""}{" · "}</>}
        {o?.title && <><span lang={o.language}>{o.title}</span>{" · "}</>}
        {raw && r.servings <= 1 ? t("원문 그대로({lang})", { lang: languageName(bodyLang) }) : t("{n}인분", { n: r.servings })}
      </p>
      {raw && (
        <p className="card mt-3 px-4 py-3 text-[14px] leading-relaxed" role="note">
          <b>{t("아직 번역하지 않은 원문이에요({lang})", { lang: languageName(bodyLang) })}</b>
          <span className="mt-0.5 block text-muted">{t("알레르기 재료를 확인하지 못했어요. 재료를 꼭 직접 확인해 주세요.")}</span>
        </p>
      )}
      {r.summary && !(raw && loc === "ko" && /원문 레시피예요/.test(r.summary)) && (
        <div className="mt-2">
          <p id="recipe-desc" className={`text-[15px] leading-relaxed text-muted ${descOpen ? "" : "line-clamp-2"}`}>{r.summary}</p>
          {r.summary.length > 60 && (
            <button type="button" onClick={() => setDescOpen((v) => !v)} aria-expanded={descOpen} aria-controls="recipe-desc"
              className="min-h-12 text-[14px] font-bold text-fg underline underline-offset-4">{descOpen ? t("접기") : t("더 보기")}</button>
          )}
        </div>
      )}

      {/* 후기로 바로 가기 — 후기는 화면 아래쪽에 있어서 */}
      <a href="#cooks" className="mt-1 inline-flex min-h-12 items-center gap-1 text-[14px] font-bold text-sage"><StarIcon size={15} filled className="text-star" />{t("이용후기 보기 · 쓰기")}</a>

      {/* 요약 카드 3칸(2026-12-22 시안): 조리 시간 · 칼로리 · 만족도 — 값이 없는 칸은 난이도 · 인분으로 채운다 */}
      {(() => {
        const cards: { key: string; label: string; value: ReactNode }[] = [
          { key: "time", label: t("조리 시간"), value: <>{r.minutesEstimated ? t("약") + " " : ""}{minutesText(r.minutes)}</> },
        ];
        if (kcal !== undefined && kcal > 0) cards.push({ key: "kcal", label: kcalOfficial ? t("칼로리 · 공식") : t("칼로리"), value: <>{kcal}<span className="ml-0.5 text-[14px]">kcal</span></> });
        if (r.rating > 0) cards.push({ key: "rating", label: t("만족도"), value: <><StarIcon size={15} filled className="mr-1 inline align-[-1px] text-star" />{r.rating.toFixed(1)}</> });
        const fill = [
          { key: "level", label: t("난이도"), value: <>{level(r.level)}</> },
          ...(raw && r.servings <= 1 ? [] : [{ key: "servings", label: t("인분"), value: <>{t("{n}인분", { n: r.servings })}</> }]),
        ];
        for (const f of fill) if (cards.length < 3) cards.push(f);
        const shown = new Set(cards.map((c) => c.key));
        return (
          <>
            <dl className="mt-4 grid grid-cols-3 gap-2">
              {cards.map((c) => (
                <div key={c.key} className="min-w-0 rounded-[16px] border border-sd-stroke bg-[var(--sd-color-bg-neutral-weak)] px-3 py-2.5">
                  <dt className="truncate text-[13px] font-medium text-muted">{c.label}</dt>
                  <dd className="mt-0.5 truncate text-[20px] font-bold tabular-nums text-fg">{c.value}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-2 text-[13px] text-faint">
              {[!shown.has("level") && t("난이도 {level}", { level: level(r.level) }), doneAt && t("지금 시작하면 {time}쯤 완성", { time: doneAt })].filter(Boolean).join(" · ") || "\u00a0"}
            </p>
          </>
        );
      })()}

      {/* 안전 안내(토마토색은 여기만) */}
      {(safety.length > 0 || isLiquor) && (
        <ul className="mt-4 space-y-2" aria-label={t("안전 안내")}>
          {safety.map((tag) => <SafetyStrip key={tag} text={safetyLabel[tag]} />)}
          {isLiquor && <SafetyStrip text={t("판매하려면 주류 제조면허가 필요해요. 식약처 안전 수칙을 지켜요.")} link />}
        </ul>
      )}

      {/* 재료 카드 */}
      <section className="card mt-6 !border-[var(--sd-color-stroke-gold)] !bg-[var(--sd-color-bg-brand-weak)] px-4 pb-2 pt-3" aria-labelledby="ing-title">
        <div className="flex items-center justify-between gap-2">
          <h2 id="ing-title" className="sd-text-title">{t("재료")}</h2>
          {/* 원문 그대로인 레시피는 재료 줄에 적힌 분량을 셈해 바꿀 수 없어 인분을 조절하지 않는다 */}
          {raw ? r.servings > 1 && <span className="min-h-12 content-center text-[16px] font-bold text-sage">{t("{n}인분 기준", { n: r.servings })}</span>
          : <div className="flex items-center" role="group" aria-label={t("인분")}>
            <button type="button" aria-label={t("1인분 줄이기")} disabled={servings <= 1} onClick={() => setServings((s) => Math.max(1, s - 1))} className="flex h-12 w-12 items-center justify-center rounded-full bg-paper text-fg disabled:opacity-30"><MinusIcon size={20} /></button>
            <span className="min-w-[80px] text-center text-[16px] font-bold text-sage" aria-live="polite">{t("{n}인분 기준", { n: servings })}</span>
            <button type="button" aria-label={t("1인분 늘리기")} disabled={servings >= 20} onClick={() => setServings((s) => Math.min(20, s + 1))} className="flex h-12 w-12 items-center justify-center rounded-full bg-paper text-fg disabled:opacity-30"><PlusIcon size={20} /></button>
          </div>}
        </div>
        {(gramsOk || (user && pantryItems.length > 0)) && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            {gramsOk ? (
              <div className="flex" role="group" aria-label={t("단위")}>
                {(["HOUSEHOLD", "METRIC"] as UnitMode[]).map((m) => (
                  <Chip key={m} selected={unitMode === m} onClick={() => setUnitMode(m)}>{m === "HOUSEHOLD" ? t("컵·숟가락") : "g"}</Chip>
                ))}
              </div>
            ) : <span />}
            {user && pantryItems.length > 0 && <span className="text-[13px] font-semibold text-ok-soft">{t("{total}개 중 {have}개 있어요", { total: r.ingredients.length, have: haveN })}</span>}
          </div>
        )}
        <ul className="divide-line divide-y">
          {r.ingredients.map((ing, i) => {
            const have = matchesPantry(ing.name, pantryItems);
            const sp = ing.sponsoredProductId ? productById.get(ing.sponsoredProductId) : undefined;
            const done = checks.includes(i);
            return (
              <li key={i} className="py-1">
                <div className="flex items-center gap-1">
                  <button type="button" role="checkbox" aria-checked={done} onClick={() => toggleCheck(i)} aria-label={t("{name} 준비했어요", { name: ing.name })}
                    className="-ml-3 flex h-12 w-12 shrink-0 items-center justify-center"><CheckBox checked={done} /></button>
                  <span aria-hidden className={`mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-paper text-[24px] max-[359px]:hidden ${done ? "opacity-45" : ""}`}>{ingredientEmoji((base.ingredients[i] ?? ing).name)}</span>
                  <span className={`min-w-0 flex-1 ${done ? "opacity-45" : ""}`}>
                    <span className={`block text-[17px] font-bold leading-snug ${done ? "line-through" : ""}`} dir={raw ? "auto" : undefined} lang={raw ? bodyLang : undefined}>
                      {ing.ingredientSlug ? <Link href={`/ingredients/${encodeURIComponent(ing.ingredientSlug)}`} className="inline-flex min-h-11 items-center hover:underline">{ing.name}</Link> : ing.name}
                      {origIng && <span lang={o!.language} className="ml-1 text-[13px] font-normal text-faint">/ {origIng[i]}</span>}
                    </span>
                    {(have || ing.note) && <span className="block text-[13px] text-muted">{have ? <span className="font-semibold text-ok-soft">{t("있어요")}</span> : null}{have && ing.note ? " · " : ""}{ing.note}</span>}
                  </span>
                  <span className={`text-[17px] font-bold tabular-nums text-fg ${done ? "opacity-45" : ""}`}>{amountFor(ing, r.servings, servings, unitMode)}</span>
                  <button type="button" onClick={() => (user ? setSubFor(ing.name) : askLogin())} aria-label={t("{name} 대신 쓸 재료", { name: ing.name })} className="-mr-2 min-h-12 min-w-12 px-1 text-[14px] font-semibold text-muted hover:text-fg">{t("대체")}</button>
                </div>
                {sp && (
                  <Link href={`/shop/${sp.id}`} className="surface2 mb-1 ml-9 mt-1 flex items-center gap-3 rounded-[14px] p-2">
                    <span className="h-11 w-11 shrink-0 overflow-hidden rounded-[10px]"><Cover src={sp.imageUrl} alt={sp.title} iconSize={20} food={false} /></span>
                    <span className="flex-1">
                      <span className="block text-[13px] font-bold text-muted">{t("광고·추천 제품")}</span>
                      <span className="block text-[14px] font-semibold leading-snug">{sp.title}</span>
                    </span>
                    <span className="text-[14px] font-bold">{won(sp.priceKrw)}</span>
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      </section>
      <div className="mt-2 flex flex-wrap items-center gap-x-3">
        <button type="button" onClick={addToShoppingList} disabled={shopBusy} className="min-h-12 rounded-full border border-[var(--sd-color-stroke-gold)] px-5 text-[16px] font-bold text-sage disabled:opacity-50">{shopBusy ? t("담는 중…") : t("🛒 재료를 장보기에 담기")}</button>
        {user && <Link href="/shopping" className="inline-flex min-h-12 items-center text-[14px] font-semibold text-muted underline">{t("장보기 목록 보기")}</Link>}
        {checks.length > 0 && <button type="button" onClick={() => { setChecks([]); writeJson(checkKey, []); }} className="ml-auto min-h-12 text-[13px] font-semibold text-faint">{t("체크 모두 풀기")}</button>}
      </div>
      {r.source && <OldMeasuresCard recipeId={r.id} />}
      <Practice recipeId={r.id} />
      <LocalSwaps recipeId={r.id} />
      <CouponChips recipeId={r.id} title={t("재료 할인 쿠폰")} className="mt-1" />

      {/* 보조 행동 줄(작은 테두리 알약) */}
      <nav aria-label={t("이 레시피로 할 수 있는 일")} className="no-scrollbar -mx-5 mt-3 flex gap-2 overflow-x-auto px-5">
        <ActionPill onClick={openPlan} icon={<PlusIcon size={16} />}>{t("식단에 넣기")}</ActionPill>
        <ActionPill onClick={() => openHelper(null)} icon={<SparkleIcon size={16} />} dialog>{t("AI에게 묻기")}</ActionPill>
        <ActionPill onClick={addToShoppingList} icon={<CartIcon size={16} />} disabled={shopBusy}>{shopBusy ? t("담는 중…") : t("장보기")}</ActionPill>
        <ActionPill onClick={() => openHelper("SUBSTITUTE")} icon={<SwapIcon size={16} />} dialog>{t("대체 재료")}</ActionPill>
        <ActionPill onClick={openBoxes} icon={<span aria-hidden>📦</span>}>{t("박스에 담기")}</ActionPill>
      </nav>

      <RecipeBadges r={r} />
      <FlavorChips flavors={r.flavors} className="mt-2" />


      {/* 조리 순서 카드 목록 */}
      <section className="mt-6" aria-labelledby="steps-title">
        <h2 id="steps-title" className="sd-text-title">{t("조리 순서")} <span className="ml-1 font-sans text-[13px] font-semibold text-muted">{r.locked ? t("앞 2단계 미리 보기") : t("{n}단계", { n: r.steps.length })}</span></h2>
        {real ? (
          <ol className="mt-2 divide-y divide-line">
            {steps.map((s, i) => (
              <li key={s.order}>
                <Link href={`/recipes/${r.slug}/cook?step=${s.order}`} aria-label={t("{n}단계부터 요리 모드로 보기", { n: s.order })} className="flex items-start gap-3 py-4">
                  <span aria-hidden className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-sd-brand-solid text-[15px] font-bold tabular-nums text-sd-fg-on-brand">{s.order}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[17px] font-medium leading-[1.6]" dir={raw ? "auto" : undefined} lang={raw ? bodyLang : undefined}>{s.text}</span>
                    {origSteps && <span lang={o!.language} className="mt-1 line-clamp-1 block text-[13px] text-faint">{origSteps[i]}</span>}
                    {s.timerSeconds ? <span className="accent-soft mt-1.5 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[13px] font-bold"><ClockIcon size={12} /> {s.timerLabel ? `${s.timerLabel} ` : ""}{s.timerSeconds < 60 ? t("{n}초", { n: s.timerSeconds }) : minutesText(Math.round(s.timerSeconds / 60))}</span> : null}
                    {s.safety.length > 0 && <span className="mt-1.5 flex items-center gap-1.5 text-[13px] font-semibold"><span aria-hidden className="h-2 w-2 shrink-0 rounded-full bg-tomato" />{s.safety.map((tag) => safetyLabel[tag]).join(" ")}</span>}
                  </span>
                  {s.imageUrl && !aiMade(s.imageUrl) && <span className="block aspect-[4/3] w-[136px] shrink-0 overflow-hidden rounded-[12px]"><Cover src={s.imageUrl} alt="" category={r.category} iconSize={32} /></span>}
                </Link>
              </li>
            ))}
          </ol>
        ) : (
        <ol className="mt-3 space-y-4">
          {steps.map((s, i) => (
            <li key={s.order}>
              <Link href={`/recipes/${r.slug}/cook?step=${s.order}`} aria-label={t("{n}단계부터 요리 모드로 보기", { n: s.order })} className="card block overflow-hidden">
                {s.imageUrl && <span className="block aspect-[4/3] w-full overflow-hidden"><Cover src={s.imageUrl} alt="" category={r.category} iconSize={48} /></span>}
                {!s.imageUrl && <StepScenePanels scene={scenes[i]} className="p-1.5 pb-0" />}
                <span className="flex items-start gap-3 p-4">
                <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sd-brand-solid text-[18px] font-bold tabular-nums text-sd-fg-on-brand">{s.order}</span>
                <span className="min-w-0 flex-1">
                  <span className="block pt-0.5 text-[18px] font-medium leading-[1.6]">{s.text}</span>
                  {origSteps && <span lang={o!.language} className="mt-1 line-clamp-1 block text-[13px] text-faint">{origSteps[i]}</span>}
                  {s.timerSeconds ? <span className="accent-soft mt-1.5 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[13px] font-bold"><ClockIcon size={12} /> {s.timerLabel ? `${s.timerLabel} ` : ""}{s.timerSeconds < 60 ? t("{n}초", { n: s.timerSeconds }) : minutesText(Math.round(s.timerSeconds / 60))}</span> : null}
                  {s.safety.length > 0 && <span className="mt-1.5 flex items-center gap-1.5 text-[13px] font-semibold"><span aria-hidden className="h-2 w-2 shrink-0 rounded-full bg-tomato" />{s.safety.map((tag) => safetyLabel[tag]).join(" ")}</span>}
                </span>
                </span>
              </Link>
            </li>
          ))}
        </ol>
        )}
        {r.locked && (
          <button type="button" onClick={() => setPaywall(true)} className="card mt-2.5 flex w-full items-center gap-4 p-4 text-left">
            <span className="surface2 flex h-12 w-12 shrink-0 items-center justify-center rounded-full"><LockIcon /></span>
            <span className="flex-1">
              <span className="block font-bold">{t("나머지 단계는 잠겨 있어요")}</span>
              <span className="block text-[14px] text-muted">{r.access === "PAID" && r.priceKrw ? t("구독하거나 {price}에 이 레시피만 살 수 있어요.", { price: won(r.priceKrw) }) : t("구독하면 모든 단계를 볼 수 있어요.")}</span>
            </span>
          </button>
        )}
      </section>

      {/* 만든 사람 */}
      {isSystem ? (
        <span className="mt-2 inline-flex min-h-12 max-w-full items-center gap-2 text-[14px] font-semibold text-muted">
          <span aria-hidden className="surface2 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[14px]">📖</span>
          {t("솥담 공개 레시피")}
        </span>
      ) : (
        <div className="mt-3 flex items-center justify-between gap-3">
          <Link href={`/creators/${encodeURIComponent(r.creator.handle)}`} className="inline-flex min-h-12 min-w-0 items-center gap-2.5 text-[15px] font-bold">
            <span className="surface2 flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full text-[14px] font-bold">
              {r.creator.avatarUrl ? <Cover src={r.creator.avatarUrl} alt="" iconSize={14} food={false} /> : r.creator.displayName.slice(0, 1)}
            </span>
            <span className="truncate">{serverWord(r.creator.displayName)}{r.creator.verified ? " ✓" : ""}</span>
          </Link>
          {user?.id !== r.creator.id && <FollowPill creatorId={r.creator.id} />}
        </div>
      )}

      {(r.themes?.length || r.region) ? (
        <div className="mt-2 flex flex-wrap gap-2" aria-label={t("테마")}>
          {r.region && (
            <Link href={`/search?mode=country&country=${r.country}&region=${encodeURIComponent(r.region)}`} className="glass rounded-full border px-3 py-1 text-[13px] font-semibold">
              📍 {t("{region} 향토 레시피", { region: regionLabel(r.region) })}
            </Link>
          )}
          {r.themes?.filter((x) => x !== "LOCAL").map((x) => (
            <Link key={x} href={`/search?mode=theme&theme=${x}`} className="glass rounded-full border px-3 py-1 text-[13px] font-semibold">
              <span aria-hidden>{themeEmoji[x]}</span> {themeLabel[x]}
            </Link>
          ))}
        </div>
      ) : null}


        {r.tips && r.tips.length > 0 && (
          <section className="card mt-4 flex gap-3 p-4" aria-labelledby="tips-title">
            <span aria-hidden className="accent-soft flex h-9 w-9 shrink-0 items-center justify-center rounded-full"><BulbIcon size={18} /></span>
            <div className="min-w-0 flex-1">
              <h2 id="tips-title" className="font-serif text-[18px] font-bold">{t("요리 팁")}</h2>
              <ul className="mt-1 space-y-1.5">
                {r.tips.map((tip, i) => <li key={i} className="text-[14px] leading-relaxed text-muted">{tip}</li>)}
              </ul>
            </div>
            {r.coverUrl && <span className="h-14 w-14 shrink-0 overflow-hidden rounded-[12px]"><Cover src={r.coverUrl} alt="" category={r.category} iconSize={20} /></span>}
          </section>
        )}

      <NutritionCard r={r} />

      {source && (
        <p className="card mt-4 px-4 py-3 text-[13px] text-muted">
          <span className="font-bold text-fg">{t("출처")}</span> · {source.attribution ?? source.name}
          {source.translated && " · " + (source.kind === "PUBLIC_DOMAIN" ? t("퍼블릭 도메인 레시피를 솥담이 번역했어요") : t("원문을 솥담이 우리말로 옮기고 정리했어요"))}
          {source.url && <> · <a href={source.url} target="_blank" rel="noreferrer noopener" className="font-semibold underline">{t("출처 보기 ↗")}</a></>}
          {(source.kind === "OPEN_LICENSE" || licenseLink(source.license)) && <> · {licenseLink(source.license)
            ? <a href={licenseLink(source.license)} target="_blank" rel="noreferrer noopener" className="font-semibold underline">{t("라이선스: {license}", { license: source.license })}</a>
            : t("라이선스: {license}", { license: source.license })}</>}
          {source.coverCredit?.match === "AI" && (
            <span className="mt-1.5 block">
              <span className="font-bold text-fg">{coverLabel(source.coverCredit, t)}</span> · {coverNote(source.coverCredit, t)} · {source.coverCredit.author}
            </span>
          )}
          {source.coverCredit && source.coverCredit.match !== "AI" && source.coverCredit.sourceUrl && (
            <span className="mt-1.5 block">
              <span className="font-bold text-fg">{coverLabel(source.coverCredit, t)}</span> · {coverNote(source.coverCredit, t)} · {source.coverCredit.author} · {source.coverCredit.licenseUrl
                ? <a href={source.coverCredit.licenseUrl} target="_blank" rel="noreferrer noopener" className="underline">{source.coverCredit.license}</a>
                : source.coverCredit.license} · <a href={source.coverCredit.sourceUrl} target="_blank" rel="noreferrer noopener" className="font-semibold underline">{source.coverCredit.site} ↗</a> · {t("크기를 줄였어요")}
            </span>
          )}
        </p>
      )}

        {r.original && <OriginalPanel original={r.original} publicDomain={source?.kind === "PUBLIC_DOMAIN"} />}

        <IngredientGuidesPanel recipe={r} />
        <RecipeToolsPanel recipe={r} />

        {!raw && <PairingsPanel recipe={r} />}

        {/* 자세히 보기 */}
        {(r.advanced && Object.keys(r.advanced).length > 0) || r.ingredients.some((i) => i.grams) || r.sources.length > 0 ? (
          <details className="card group mt-6">
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between px-5 font-bold">
              {t("자세히 보기")} <ChevronDown className="transition-transform group-open:rotate-180" />
            </summary>
            <div className="space-y-5 px-5 pb-5 text-[15px]">
              {r.advanced && Object.keys(r.advanced).length > 0 && (
                <div>
                  <h3 className="font-bold">{t("전문 정보")}</h3>
                  <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
                    {Object.entries(r.advanced).map(([k, v]) => (<Fragment key={k}><dt className="text-muted">{k}</dt><dd>{v}</dd></Fragment>))}
                  </dl>
                </div>
              )}
              {r.ingredients.some((i) => i.grams) && (
                <div>
                  <h3 className="font-bold">{t("무게로 보기 ({n}인분)", { n: servings })}</h3>
                  <ul className="mt-2 space-y-0.5">
                    {r.ingredients.filter((i) => i.grams).map((i, n) => <li key={n}>{i.name} {scaleGrams(i.grams!, r.servings, servings)}g</li>)}
                  </ul>
                </div>
              )}
              {r.sources.length > 0 && (
                <div>
                  <h3 className="font-bold">{t("출처·라이선스")}</h3>
                  <ul className="mt-2 list-disc space-y-0.5 pl-5">{r.sources.map((s, i) => <li key={i}>{s}</li>)}</ul>
                </div>
              )}
            </div>
          </details>
        ) : null}

        {/* 크리에이터 응원 — 차분하게(공개 레시피는 받을 사람이 없어서 숨긴다) */}
        {!isSystem && <div className="card mt-6 flex items-center gap-3 p-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-stone text-lg font-bold">
            {r.creator.avatarUrl ? <Cover src={r.creator.avatarUrl} alt="" iconSize={18} /> : r.creator.displayName.slice(0, 1)}
          </span>
          <div className="flex-1">
            <p className="font-bold">{serverWord(r.creator.displayName)}</p>
            <p className="text-[13px] text-muted">{t("맛있었다면 응원을 보내 봐요.")}</p>
          </div>
          <SecondaryButton onClick={() => setTipOpen(true)}>{t("응원하기")}</SecondaryButton>
        </div>}

        <NoteEditor recipeId={r.id} />

        <CookReviews recipe={r} onToast={setToast} />

        <Similar recipeId={r.id} />

        <div className="mt-6 flex justify-end"><ReportButton targetType="RECIPE" targetId={r.id} label={t("이 레시피 신고하기")} /></div>

      </div>

      {/* 화면 아래 고정 막대(DESIGN §14.3): 저장 ♡ | 세로 선 | 시간·인분(두 줄) | 오른쪽 '요리 시작'. 하단 탭 대신 */}
      <BottomActionBar r={r} servings={servings} saved={saved} onToggleSave={() => void toggleSave()} href={`/recipes/${r.slug}/cook${servings !== r.servings ? `?servings=${servings}` : ""}`} label={startLabel} />

      {toast && <div className="in-col pointer-events-none fixed bottom-[96px] z-40 flex justify-center px-4"><div role="status" className="anim-fade w-fit rounded-full bg-inverse px-5 py-3 text-[15px] font-semibold text-inverse-fg shadow-soft">{toast}</div></div>}

      <PaywallSheet open={paywall} onClose={() => setPaywall(false)}
        reason={t("\"{title}\"의 나머지 단계를 보려면 구독하거나 이 레시피를 사야 해요. 사진, 재료, 앞 2단계는 무료로 볼 수 있어요.", { title: r.title })}
        purchase={r.access === "PAID" && r.priceKrw ? { recipeId: r.id, priceKrw: r.priceKrw } : undefined}
        onPurchased={() => { setPaywall(false); onChanged(); }} />
      {!isSystem && <TipSheet open={tipOpen} onClose={() => setTipOpen(false)} recipe={r} />}
      <SubstituteSheet recipeId={r.id} ingredient={subFor} onClose={() => setSubFor(null)} />
      <CollectionsSheet open={boxOpen} onClose={() => setBoxOpen(false)} recipeId={r.id} onToast={setToast} />
      <AiHelperSheet open={helperOpen} onClose={() => setHelperOpen(false)} recipe={r} initialTopic={helperTopic} />
      <ShareSheet open={shareOpen} onClose={() => setShareOpen(false)} target={shareTarget} onToast={setToast} />
      <PlanSheet open={planOpen} onClose={() => setPlanOpen(false)} recipe={r} servings={servings} onToast={setToast} />
    </article>
  );
}

/** 번역 레시피의 원문(펼치기). 원문 언어(lang)로 읽게 한다. */
function OriginalPanel({ original: o, publicDomain }: { original: NonNullable<RecipeDetail["original"]>; publicDomain: boolean }) {
  const [open, setOpen] = useState(false);
  const lang = langLabel[o.language] ?? o.language;
  return (
    <section className="card mt-6" aria-labelledby="orig-title">
      <h2 id="orig-title" className="sr-only">{t("원문")}</h2>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-controls="orig-body"
        className="flex min-h-14 w-full items-center justify-between gap-3 px-5 text-left font-bold">
        <span>
          <span className="block">{open ? t("{lang} 원문 접기", { lang }) : t("{lang} 원문 보기", { lang })}</span>
          <span className="block text-[13px] font-semibold text-muted">{publicDomain ? t("퍼블릭 도메인 레시피를 솥담이 번역했어요") : t("원문을 솥담이 우리말로 옮기고 정리했어요")}</span>
        </span>
        <ChevronDown className={`shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div id="orig-body" lang={o.language} className="anim-fade space-y-4 border-t border-line px-5 pb-5 pt-4 text-[15px] leading-relaxed">
          <p className="dish-title text-[20px]">{o.title}</p>
          {o.ingredients.length > 0 && (
            <div>
              <h3 className="text-[13px] font-bold text-muted" lang="ko">{t("재료(원문)")}</h3>
              <ul className="mt-1 list-disc space-y-0.5 pl-5">{o.ingredients.map((x, i) => <li key={i}>{x}</li>)}</ul>
            </div>
          )}
          {o.steps.length > 0 && (
            <div>
              <h3 className="text-[13px] font-bold text-muted" lang="ko">{t("만드는 순서(원문)")}</h3>
              <ol className="mt-1 list-decimal space-y-1 pl-5">{o.steps.map((x, i) => <li key={i}>{x}</li>)}</ol>
            </div>
          )}
          <p className="text-[13px] text-muted" lang="ko">{t("번역이 원문과 다르게 읽히면 원문을 따라 주세요.")}</p>
        </div>
      )}
    </section>
  );
}

/** 행동 알약(어두운 면) */

/** 만든 사람 옆 크림 알약 '+ 팔로우'(DESIGN §18.5). 로그인 안 했으면 로그인 화면으로 */
function FollowPill({ creatorId }: { creatorId: number }) {
  const { user } = useAuth();
  const [following, setFollowing] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!user) return;
    let alive = true;
    api.creators.following().then((list) => { if (alive) setFollowing(list.some((c) => c.id === creatorId)); }).catch(() => {});
    return () => { alive = false; };
  }, [user, creatorId]);
  async function toggle() {
    if (!user) { askLogin(); return; }
    const next = !following;
    setBusy(true); setFollowing(next);
    try { if (next) await api.creators.follow(creatorId); else await api.creators.unfollow(creatorId); }
    catch { setFollowing(!next); }
    finally { setBusy(false); }
  }
  return (
    <button type="button" onClick={toggle} disabled={busy} aria-pressed={following} className="group flex min-h-12 shrink-0 items-center">
      <span className={`sd-press-inner inline-flex h-10 items-center gap-1 rounded-full px-4 text-[14px] font-bold ${following ? "bg-[var(--sd-color-bg-neutral-weak)] text-fg" : "bg-sd-brand-solid text-sd-fg-on-brand"}`}>
        {following ? t("팔로잉") : <><PlusIcon size={15} strokeWidth={2.4} /> {t("팔로우")}</>}
      </span>
    </button>
  );
}

function ActionPill({ children, icon, onClick, disabled, dialog }: { children: ReactNode; icon: React.ReactNode; onClick: () => void; disabled?: boolean; dialog?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-haspopup={dialog ? "dialog" : undefined}
      className="group inline-flex min-h-12 shrink-0 items-center disabled:opacity-50">
      <span className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full border border-line px-3.5 text-[14px] font-semibold text-fg group-hover:border-sage">
        <span aria-hidden className="text-sage">{icon}</span>{children}
      </span>
    </button>
  );
}

/** 지금 시작하면 끝나는 시각 "오후 3:03". 화면에 붙은 뒤 계산하고 1분마다 다시 센다. */
function useDoneAt(minutes: number) {
  const [text, setText] = useState<string | null>(null);
  useEffect(() => {
    const calc = () => {
      const d = new Date(Date.now() + minutes * 60_000);
      const h = d.getHours();
      const hh = h % 12 === 0 ? 12 : h % 12, mm = String(d.getMinutes()).padStart(2, "0");
      setText(h < 12 ? t("오전 {h}:{m}", { h: hh, m: mm }) : t("오후 {h}:{m}", { h: hh, m: mm }));
    };
    calc();
    const iv = setInterval(calc, 60_000);
    return () => clearInterval(iv);
  }, [minutes]);
  return text;
}

/** 식단에 넣기: 날짜(오늘부터 7일)와 끼니를 고르면 주간 식단에 넣는다. */
function PlanSheet({ open, onClose, recipe, servings, onToast }: { open: boolean; onClose: () => void; recipe: RecipeDetail; servings: number; onToast: (t: string) => void }) {
  const days = useMemo(() => {
    const pad = (n: number) => String(n).padStart(2, "0");
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(); d.setDate(d.getDate() + i);
      return { v: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, label: i === 0 ? t("오늘") : i === 1 ? t("내일") : d.toLocaleDateString(intlLocale(), { month: "numeric", day: "numeric", weekday: "short" }) };
    });
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const [date, setDate] = useState<string | null>(null);
  const [slot, setSlot] = useState<MealSlot>("DINNER");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const day = date ?? days[0].v;
  async function add() {
    setBusy(true); setErr(null);
    try {
      await api.mealPlan.add({ date: day, slot, recipeId: recipe.id, servings });
      onToast(t("{day} {slot} 식단에 넣었어요.", { day: days.find((d) => d.v === day)?.label ?? "", slot: mealSlotLabel[slot] }));
      onClose();
    } catch (e) { setErr(errorMessage(e)); } finally { setBusy(false); }
  }
  return (
    <Sheet open={open} onClose={onClose} title={t("식단에 넣기")}>
      <p className="text-[15px] text-muted">{recipe.title} · {t("{n}인분", { n: servings })}</p>
      <p className="mb-2 mt-4 text-[15px] font-bold">{t("언제 먹을까요?")}</p>
      <div className="no-scrollbar -mx-6 flex gap-2 overflow-x-auto px-6" role="group" aria-label={t("날짜")}>
        {days.map((d) => <Chip key={d.v} selected={day === d.v} onClick={() => setDate(d.v)}>{d.label}</Chip>)}
      </div>
      <p className="mb-2 mt-4 text-[15px] font-bold">{t("어느 끼니요?")}</p>
      <div className="flex flex-wrap gap-2" role="group" aria-label={t("끼니")}>
        {MEAL_SLOTS.map((m) => <Chip key={m} selected={slot === m} onClick={() => setSlot(m)}>{mealSlotLabel[m]}</Chip>)}
      </div>
      {err && <p role="alert" className="mt-3 font-semibold">{err}</p>}
      <div className="mt-5"><PrimaryButton onClick={add} disabled={busy}>{busy ? t("넣는 중…") : t("식단에 넣기")}</PrimaryButton></div>
      <Link href="/plan" className="mt-2 inline-flex min-h-12 items-center text-[14px] font-semibold text-muted underline">{t("주간 식단 보기")}</Link>
    </Sheet>
  );
}

function SafetyStrip({ text, link }: { text: string; link?: boolean }) {
  return (
    <li className="glass flex items-center gap-3 rounded-[14px] border-l-4 border-l-tomato px-4 py-3 text-[15px] font-semibold">
      <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full bg-tomato" />
      <span className="flex-1">{text}{link && <> <Link href="/safety" className="underline">{t("안전 수칙 보기")}</Link></>}</span>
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
      onDone: () => setMsg(t("{name}님에게 응원을 보냈어요. 고마워요!", { name: recipe.creator.displayName })),
    });
  }
  const busy = checkout.busy;
  return (
    <Sheet open={open} onClose={onClose} title={t("{name}님 응원하기", { name: recipe.creator.displayName })}>
      <p className="text-muted">{t("보낸 응원은 크리에이터에게 대부분 전해져요.")}</p>
      <div className="mt-4 grid grid-cols-3 gap-2">
        {[1000, 3000, 5000].map((a) => (
          <button key={a} type="button" onClick={() => setAmount(a)} aria-pressed={amount === a}
            className={`min-h-14 rounded-full text-[16px] font-bold ${amount === a ? "bg-sage text-on-sage" : "bg-stone"}`}>{won(a)}</button>
        ))}
      </div>
      <div className="mt-5"><PrimaryButton onClick={send} disabled={busy}>{busy ? t("결제를 준비하는 중…") : t("{price} 보내기", { price: won(amount) })}</PrimaryButton></div>
      <p className="mt-2 text-center text-[13px] text-muted">{t("결제 페이지에서 한 번 더 확인해요. 응원은 돌려받을 수 없어요.")}</p>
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
      <h2 id="similar-title" className="mb-4 font-serif text-[22px] font-bold">{t("비슷한 레시피")}</h2>
      {q.loading ? <CardGridSkeleton count={2} /> : <FeedGrid items={q.data ?? []} />}
    </section>
  );
}

/** 상세 화면 아래 고정 막대: 위 가는 선 + 바탕색 면(높이 72) */
function BottomActionBar({ r, servings, href, label, saved, onToggleSave }: { r: RecipeDetail; servings: number; href: string; label: string; saved: boolean; onToggleSave: () => void }) {
  return (
    <div className="in-col fixed bottom-0 z-30 rounded-t-[24px] border-t border-sd-stroke bg-paper shadow-s3" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
      <div className="flex h-[72px] items-center gap-3 px-5">
        <button type="button" onClick={onToggleSave} aria-pressed={saved} aria-label={saved ? t("{title} 저장 빼기", { title: r.title }) : t("{title} 저장하기", { title: r.title })}
          className={`sd-press-icon -ml-3 flex h-12 w-12 shrink-0 items-center justify-center rounded-full ${saved ? "text-sd-fg-brand" : "text-sd-fg-muted"}`}>
          <HeartIcon size={24} filled={saved} />
        </button>
        <span aria-hidden className="h-8 w-px shrink-0 bg-[var(--sd-color-stroke-neutral-muted)]" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-t6 font-bold">{r.minutesEstimated ? t("약") + " " : ""}{minutesText(r.minutes)}</p>
          <p className="truncate text-t3 text-sd-fg-subtle">{bodyLanguage(r) !== "ko" && r.servings <= 1 ? "" : `${t("{n}인분", { n: servings })} · `}{level(r.level)}</p>
        </div>
        <Link href={href} className={buttonCls("brandSolid", "medium", "shrink-0 px-6 text-t5")}>
          <PlayIcon size={16} /> {label}
        </Link>
      </div>
    </div>
  );
}

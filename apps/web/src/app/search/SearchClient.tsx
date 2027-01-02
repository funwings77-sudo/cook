"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import type { Allergen, Category, CookingMethod, Course, Diet, Level, RecipeCard, RecipeQueryV3 } from "@sotdam/shared";
import { categoryLabel, continentLabel, levelLabel, countryName, parseCountries, wholeContinent, intlLocale, regionLabel, t, localized, themeLabel, themeEmoji, type RecipeTheme } from "@sotdam/shared";
import type { RecipeQuery } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync, useDebounced } from "@/lib/hooks";
import { country, flag } from "@/lib/format";
import { Chip, MoreLink, Screen, SecondaryButton, SectionTitle, inputCls } from "@/components/ui";
import { CardGridSkeleton, EmptyState, ErrorState } from "@/components/states";
import { FeedGrid } from "@/components/FeedGrid";
import { CountryRegionSheet } from "@/components/CountryRegionSheet";
import { SearchBox, rememberPick } from "@/components/SearchBox";
import { CheckIcon, ChevronDown, ChevronRight, ClockIcon, FilterIcon, Glyph, GridIcon, Ic, ListIcon, MinusIcon, PlusIcon, SearchIcon, SparkleIcon, XIcon } from "@/components/Icons";
import { ALLERGENS, COOKING_METHODS, COURSES, DIETS, KCAL_LIMITS, MAIN_COURSES, allergenLabel, cookingMethodLabel, courseLabel, dietLabel, recipeSourceLabel } from "@/lib/labels";
import { EstimateTag } from "@/components/v3ui";
import { won } from "@sotdam/shared";

type Mode = "have" | "country" | "time" | "theme" | null;
type Sort = NonNullable<RecipeQuery["sort"]>;
const TIMES = [15, 30, 60, 120];
const sortLabel: Record<Sort, string> = localized({ VERIFIED: "검수 먼저", POPULAR: "인기 많은 순", NEW: "새로 올라온 순", KCAL_ASC: "열량 낮은 순" });
const COSTS = [2000, 3000, 5000, 8000];
type Source = NonNullable<RecipeQueryV3["source"]>;
const SORTS = Object.keys(sortLabel) as Sort[];
const list = (v: string | null) => (v ? v.split(",").filter(Boolean) : []);
const selectCls = "chip-select";

export function SearchClient({ initial }: { initial?: RecipeCard[] }) {
  const sp = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const { user, ready } = useAuth();

  const [q, setQ] = useState(sp.get("q") ?? "");
  // 결과 보기: 목록 줄(기본, DESIGN §14.2) 또는 2열 카드. 고른 것은 기기에 기억한다
  const [layout, setLayout] = useState<"list" | "grid">("list");
  useEffect(() => { try { if (localStorage.getItem("sotdam.searchLayout") === "grid") setLayout("grid"); } catch {} }, []);
  function chooseLayout(l: "list" | "grid") { setLayout(l); try { localStorage.setItem("sotdam.searchLayout", l); } catch {} }
  const [mode, setMode] = useState<Mode>((sp.get("mode") as Mode) ?? null);
  const [ctry, setCtry] = useState<string | null>(sp.get("country"));
  const [maxMinutes, setMax] = useState<number | null>(sp.get("maxMinutes") ? Number(sp.get("maxMinutes")) : null);
  const [cat, setCat] = useState<Category | "">((sp.get("category") as Category) ?? "");
  const [lvl, setLvl] = useState<Level | "">((sp.get("level") as Level) ?? "");
  const [sort, setSort] = useState<Sort>(SORTS.includes(sp.get("sort") as Sort) ? (sp.get("sort") as Sort) : "VERIFIED");
  // v3 거르기
  const [exclude, setExclude] = useState<string[]>(list(sp.get("exclude")));
  const [diets, setDiets] = useState<Diet[]>(list(sp.get("diets")) as Diet[]);
  const [allergenFree, setAllergenFree] = useState<Allergen[]>(list(sp.get("allergenFree")) as Allergen[]);
  const [maxCost, setMaxCost] = useState<number | null>(sp.get("maxCostKrw") ? Number(sp.get("maxCostKrw")) : null);
  const [course, setCourse] = useState<Course | "">((sp.get("course") as Course) ?? "");
  const [servings, setServings] = useState<number | null>(sp.get("servings") ? Number(sp.get("servings")) : null);
  // v4 향토 지역 · 협찬 빼기
  const [region, setRegion] = useState<string | null>(sp.get("region"));
  const picked = parseCountries(ctry); // 나라는 여러 개(쉼표)
  // 지역은 쉼표로 여러 곳(같은 나라 안)
  const regionList = region ? region.split(",").filter(Boolean) : [];
  const [regionSheet, setRegionSheet] = useState(false);
  // 테마(향토요리·정밀 레시피…)
  const [theme, setTheme] = useState<RecipeTheme | null>((sp.get("theme") as RecipeTheme) ?? null);
  const [hideSponsored, setHideSponsored] = useState(sp.get("sponsored") === "false");
  // v6 조리법 · 열량 상한 · 출처
  const [method, setMethod] = useState<CookingMethod | "">((sp.get("cookingMethod") as CookingMethod) ?? "");
  const [maxKcal, setMaxKcal] = useState<number | null>(sp.get("maxKcal") ? Number(sp.get("maxKcal")) : null);
  const [source, setSource] = useState<Source | "">(sp.get("source") === "PUBLIC" || sp.get("source") === "CREATOR" ? (sp.get("source") as Source) : "");
  // 사람이 찍은 단계 사진이 있는 요리만
  const [stepPhotos, setStepPhotos] = useState(sp.get("stepPhotos") === "true");
  const extraCount = exclude.length + diets.length + allergenFree.length + (maxCost ? 1 : 0) + (course ? 1 : 0) + (servings ? 1 : 0) + (hideSponsored ? 1 : 0)
    + (method ? 1 : 0) + (maxKcal ? 1 : 0) + (source ? 1 : 0);
  const [moreOpen, setMoreOpen] = useState(extraCount > 0 || sp.get("filters") === "1");
  const dq = useDebounced(q.trim(), 300);

  const pantry = useAsync(() => api.pantry.get(), [user?.id], ready && !!user && mode === "have");
  const have = mode === "have" ? pantry.data ?? [] : [];

  useEffect(() => {
    const p = new URLSearchParams();
    if (dq) p.set("q", dq);
    if (mode) p.set("mode", mode);
    if (ctry) p.set("country", ctry);
    if (maxMinutes) p.set("maxMinutes", String(maxMinutes));
    if (cat) p.set("category", cat);
    if (lvl) p.set("level", lvl);
    if (exclude.length) p.set("exclude", exclude.join(","));
    if (diets.length) p.set("diets", diets.join(","));
    if (allergenFree.length) p.set("allergenFree", allergenFree.join(","));
    if (maxCost) p.set("maxCostKrw", String(maxCost));
    if (course) p.set("course", course);
    if (servings) p.set("servings", String(servings));
    if (region) p.set("region", region);
    if (theme) p.set("theme", theme);
    if (hideSponsored) p.set("sponsored", "false");
    if (method) p.set("cookingMethod", method);
    if (maxKcal) p.set("maxKcal", String(maxKcal));
    if (source) p.set("source", source);
    if (stepPhotos) p.set("stepPhotos", "true");
    if (sort !== "VERIFIED") p.set("sort", sort);
    const s = p.toString();
    router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false });
  }, [dq, mode, ctry, maxMinutes, cat, lvl, exclude, diets, allergenFree, maxCost, course, servings, region, theme, hideSponsored, method, maxKcal, source, stepPhotos, sort, router, pathname]);

  const countries = useAsync(() => api.recipes.countries(), [], ready && (mode === "country" || regionSheet), "countries");
  // 레시피가 있는 나라만, 많은 순(목록을 못 받으면 원래 순서로 다 보인다)
  const countryList = countries.data ? countries.data.filter((x) => x.count > 0 && (countryName[x.country] || x.country === "ZZ")).map((x) => x.country).sort((a, b) => Number(a === "ZZ") - Number(b === "ZZ")) : Object.keys(countryName);
  const countryCount = new Map((countries.data ?? []).map((x) => [x.country, x.count]));
  const countryTotal = (countries.data ?? []).reduce((n, x) => n + x.count, 0);
  const whole = countries.data ? wholeContinent(picked, countryList) : null;
  const placeName = whole ? continentLabel[whole] : picked.length > 1 ? t("{first} 외 {n}곳", { first: country(picked[0]), n: picked.length - 1 }) : picked.length ? country(picked[0]) : "";
  // 고른 나라 · 지역 요약 칩(✕ 로 지우기) — '나라로' 칩 줄과 결과 머리글 아래에 함께 쓴다
  const placeChip = ctry ? (
            <button type="button" onClick={() => { setCtry(null); setRegion(null); }} aria-label={t("나라·지역 필터 지우기")}
              className="group inline-flex min-h-12 shrink-0 items-center">
              <span className="sd-press-inner inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-[14px] bg-[var(--sd-color-bg-neutral-solid)] px-4 text-t4 font-semibold text-[var(--sd-color-fg-on-neutral-solid)]">
                <Ic name="globe" size={17} exact />{placeName}
                {regionList.length > 0 && <span>, {regionList.length > 1 ? t("{first} 외 {n}곳", { first: regionLabel(regionList[0]), n: regionList.length - 1 }) : regionLabel(regionList[0])}</span>}
                <XIcon size={14} />
              </span>
            </button>
  ) : null;
  const themes = useAsync(() => api.recipes.themes(ctry ?? undefined), [ctry], ready && mode === "theme", `themes:${ctry ?? ""}`);
  const active = !!(dq || mode === "country" || ctry || region || theme || maxMinutes || cat || lvl || stepPhotos || extraCount || (mode === "have" && have.length));
  const query: RecipeQuery & RecipeQueryV3 = {
    q: dq || undefined, country: ctry ?? undefined, maxMinutes: maxMinutes ?? undefined,
    category: cat || undefined, level: lvl || undefined, have: have.length ? have : undefined, sort, size: 24,
    exclude: exclude.length ? exclude : undefined, diets: diets.length ? diets : undefined,
    allergenFree: allergenFree.length ? allergenFree : undefined, maxCostKrw: maxCost ?? undefined,
    course: course || undefined, servings: servings ?? undefined,
    region: region ?? undefined, theme: theme ?? undefined, sponsored: hideSponsored ? false : undefined,
    cookingMethod: method || undefined, maxKcal: maxKcal ?? undefined, source: source || undefined, stepPhotos: stepPhotos || undefined,
  };
  const results = useAsync(() => api.recipes.search(query), [JSON.stringify(query)], ready && active);
  // 더 보기: 첫 쪽(24개) 뒤의 쪽들. 조건이 바뀌면(qKey) 버린다 — "N개를 찾았어요"와 실제로 볼 수 있는 수가 맞게
  const qKey = JSON.stringify(query);
  const [extra, setExtra] = useState<{ key: string; items: RecipeCard[]; page: number; done?: boolean }>({ key: "", items: [], page: 0 });
  const [moreBusy, setMoreBusy] = useState(false);
  const [moreError, setMoreError] = useState(false);
  const extraItems = extra.key === qKey ? extra.items : [];
  const shownItems = results.data ? [...results.data.items, ...extraItems.filter((x) => !results.data!.items.some((y) => y.id === x.id))] : [];
  const canMore = !!results.data && shownItems.length < results.data.total && !(extra.key === qKey && extra.done);
  async function loadMore() {
    if (moreBusy) return;
    setMoreBusy(true); setMoreError(false);
    const page = (extra.key === qKey ? extra.page : 0) + 1;
    try {
      const r = await api.recipes.search({ ...query, page });
      setExtra((e) => ({ key: qKey, items: [...(e.key === qKey ? e.items : []), ...r.items], page, done: r.items.length === 0 }));
    } catch { setMoreError(true); } finally { setMoreBusy(false); }
  }
  const popular = useAsync(async () => (await api.recipes.list({ sort: "POPULAR", size: 6 })).items, [], ready && !active, "search-popular", initial);
  const noResults = !!results.data && results.data.items.length === 0;
  // 0건이면: 검색어가 있으면 낱말·초성·재료로 비슷한 레시피 3개(recipes.suggest), 없거나 실패하면 인기 레시피.
  const similar = useAsync(async () => {
    if (dq) {
      try { const r = await api.recipes.suggest(dq, 3); if (r.length) return r; } catch { /* 아래로 */ }
    }
    return (await api.recipes.list({ category: cat || undefined, sort: "POPULAR", size: 3 })).items;
  }, [dq, cat, noResults], noResults);

  function pickMode(m: Mode) {
    setMode(mode === m ? null : m);
    // 나라 · 지역은 결과 머리글의 거르기로도 고르므로 찾기 방식을 바꿔도 남긴다(✕ 로 지운다)
    if (m !== "time") setMax(null);
    if (m !== "theme") setTheme(null);
  }

  return (
    <Screen>
      <header className="pt-3">
        <div className="min-w-0">
          <h1 className="text-[25px] font-semibold leading-[31px] tracking-[-0.9px]">{t("찾기")}</h1>
          <p className="mt-1 text-[14px] leading-5 text-muted">{t("재료·요리 이름, 초성으로도 찾아요")}</p>
        </div>
      </header>
      <div className="sticky-band sticky top-0 z-30 -mx-5 px-5 pb-2 pt-2">
        <h2 className="sr-only">{t("레시피 찾기")}</h2>
        <SearchBox value={q} onChange={setQ} onSearch={(term) => setQ(term)} autoFocus={sp.get("focus") === "1"}
          onBrowse={(b) => {
            // 둘러보기: 테마는 '테마로', 음식 종류 · 조리법은 자세히 거르기 조건으로
            if (b.kind === "theme") { setMode("theme"); setTheme(b.value as RecipeTheme); setMax(null); }
            else if (b.kind === "course") setCourse(b.value);
            else setMethod(b.value);
          }}
          trailing={<button type="button" aria-label={t("자세히 거르기")} aria-expanded={moreOpen} aria-controls="more-filters" onClick={() => setMoreOpen((o) => !o)} className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] ${moreOpen || extraCount ? "text-sage" : "text-fg"}`}><FilterIcon size={20} /></button>} />
      </div>

      {/* AI에게 물어보기 카드 */}
      <Link href="/ai" className="card mt-3 flex min-h-[72px] items-center gap-[13px] px-[13px] py-3">
        <span aria-hidden className="icon-tile is-warm"><SparkleIcon size={20} /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-bold">{t("AI에게 물어보기")}</span>
          <span className="block truncate text-[13px] text-muted">{t("“든든한 고기 요리”처럼 말하면 골라 줘요")}</span>
        </span>
        <ChevronRight size={20} className="shrink-0 text-faint" />
      </Link>

      <div className="mt-2 grid grid-cols-3 gap-2">
        <BigTile on={mode === "country"} onClick={() => pickMode("country")} icon={<span aria-hidden><Glyph e="🌏" size={22} /></span>} label={t("나라로")} />
        <BigTile on={mode === "time"} onClick={() => pickMode("time")} icon={<ClockIcon size={22} />} label={t("시간으로")} />
        <BigTile on={mode === "theme"} onClick={() => pickMode("theme")} icon={<span aria-hidden><Glyph e="🏷️" size={22} /></span>} label={t("테마로")} />
      </div>

      {mode === "have" && (
        <div className="mt-4">
          {!user ? (
            <p className="glass rounded-[20px] p-4 text-[15px]"><Link href="/login?next=/search" className="font-bold underline">{t("로그인")}</Link>{t("하고")} <b>{t("내 주방")}</b>{t("에 가진 재료를 골라 두면 바로 찾아 줘요.")}</p>
          ) : pantry.loading ? <p className="text-muted">{t("가진 재료를 불러오는 중이에요…")}</p>
            : pantry.error ? <ErrorState compact error={pantry.error} onRetry={pantry.reload} />
            : !have.length ? <p className="glass rounded-[20px] p-4 text-[15px]">{t("아직 고른 재료가 없어요.")} <Link href="/kitchen" className="font-bold underline">{t("내 주방")}</Link>{t("에서 골라 봐요.")}</p>
            : <p className="text-[15px] text-muted">{t("가진 재료 {n}개로 찾고 있어요: {items}", { n: have.length, items: have.slice(0, 6).join(", ") + (have.length > 6 ? " " + t("등") : "") })}</p>}
          <Link href="/kitchen/cook-now" className="glass mt-3 flex min-h-16 items-center gap-3 rounded-[20px] p-4 shadow-soft">
            <span aria-hidden><Glyph e="🥕" size={22} /></span>
            <span className="flex-1">
              <span className="block font-bold">{t("지금 만들 수 있는 요리 자세히 보기")}</span>
              <span className="block text-[13px] text-muted">{t("냉장고·양념까지 적으면 바로 / 조금만 사면 / 장보면 으로 나눠 줘요. 로그인 없이도 돼요.")}</span>
            </span>
            <ChevronRight size={18} className="shrink-0 text-[#a19d94]" />
          </Link>
        </div>
      )}
      {mode === "country" && (
        <div className="mt-3 flex flex-wrap items-center gap-x-2" aria-label={t("나라")}>
          <Chip soft selected={!ctry} onClick={() => { setCtry(null); setRegion(null); }}>
            {t("전체")}{countries.data && <span className="text-[13px] opacity-70">{countryTotal.toLocaleString(intlLocale())}</span>}
          </Chip>
          {/* 나라 · 지역 거르기: 바텀시트에서 대륙 → 나라 여러 개(나라가 하나면 지역도) */}
          <Chip soft selected={false} onClick={() => setRegionSheet(true)} icon={<FilterIcon size={15} />}>
            {t("나라·지역")}
          </Chip>
          {ctry && placeChip}
        </div>
      )}
      <CountryRegionSheet
        open={regionSheet}
        onClose={() => setRegionSheet(false)}
        countries={countryList}
        counts={countryCount}
        total={countries.data ? countryTotal : null}
        picked={picked}
        regions={regionList}
        onApply={(cs, rs) => { setCtry(cs.length ? cs.join(",") : null); setRegion(rs.length ? rs.join(",") : null); }}
      />
      {mode === "theme" && (
        <div className="mt-4" aria-label={t("테마")}>
          {themes.loading ? <p className="text-[15px] text-muted">{t("테마를 불러오는 중이에요…")}</p>
            : themes.error ? <ErrorState compact error={themes.error} onRetry={themes.reload} />
            : (
              <div className="flex flex-wrap gap-2">
                {(themes.data ?? []).map((x) => (
                  <Chip soft key={x.theme} selected={theme === x.theme} onClick={() => setTheme(theme === x.theme ? null : x.theme)}>
                    <Glyph e={themeEmoji[x.theme]} size={17} />{themeLabel[x.theme]} <span className="text-[13px] opacity-70">{x.count}</span>
                  </Chip>
                ))}
              </div>
            )}
        </div>
      )}
      {mode === "time" && (
        <div className="mt-4 flex flex-wrap gap-2">
          {TIMES.map((m) => <Chip soft key={m} selected={maxMinutes === m} onClick={() => setMax(maxMinutes === m ? null : m)}>{m < 60 ? t("{n}분 안에", { n: m }) : t("{n}시간 안에", { n: m / 60 })}</Chip>)}
        </div>
      )}

      {/* 거르기는 3개까지만 */}
      <div className="mt-5 flex flex-wrap gap-2" aria-label={t("거르기")}>
        <select aria-label={t("종류")} className={selectCls} value={cat} onChange={(e) => setCat(e.target.value as Category | "")}>
          <option value="">{t("모든 종류")}</option>
          {(Object.keys(categoryLabel) as Category[]).map((c) => <option key={c} value={c}>{categoryLabel[c]}</option>)}
        </select>
        <select aria-label={t("난이도")} className={selectCls} value={lvl} onChange={(e) => setLvl(e.target.value as Level | "")}>
          <option value="">{t("모든 난이도")}</option>
          {(Object.keys(levelLabel) as Level[]).map((l) => <option key={l} value={l}>{levelLabel[l]}</option>)}
        </select>
        <select aria-label={t("정렬")} className={selectCls} value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
          {(Object.keys(sortLabel) as Sort[]).map((s) => <option key={s} value={s}>{sortLabel[s]}</option>)}
        </select>
        <button type="button" onClick={() => setMoreOpen((o) => !o)} aria-expanded={moreOpen} aria-controls="more-filters"
          className={`inline-flex h-[42px] items-center gap-[7px] rounded-[14px] border px-[15px] text-t4 font-medium ${extraCount ? "border-sd-stroke-brand bg-sd-brand-weak" : "border-line bg-white"}`}>
          <FilterIcon size={16} />{t("자세히 거르기")}{extraCount ? ` ${extraCount}` : ""}
        </button>
        <Chip soft className="!min-h-[42px]" selected={stepPhotos} icon="📷" onClick={() => setStepPhotos((v) => !v)}>{t("단계 사진 있는 요리")}</Chip>
      </div>
      {stepPhotos && <p className="mt-1 text-[13px] text-muted">{t("요리하는 과정을 실제로 찍은 사진이 있는 요리만 보여 줘요.")}</p>}

      {moreOpen && (
        <MoreFilters
          exclude={exclude} setExclude={setExclude} diets={diets} setDiets={setDiets}
          allergenFree={allergenFree} setAllergenFree={setAllergenFree} maxCost={maxCost} setMaxCost={setMaxCost}
          course={course} setCourse={setCourse} servings={servings} setServings={setServings}
          hideSponsored={hideSponsored} setHideSponsored={setHideSponsored}
          method={method} setMethod={setMethod} maxKcal={maxKcal} setMaxKcal={setMaxKcal} source={source} setSource={setSource}
          onReset={() => { setExclude([]); setDiets([]); setAllergenFree([]); setMaxCost(null); setCourse(""); setServings(null); setHideSponsored(false); setMethod(""); setMaxKcal(null); setSource(""); }} />
      )}

      {!active ? (
        <>
          <p className="mt-5 text-[14px] text-muted">{t("검색어를 쓰거나 위에서 하나를 골라 봐요.")}</p>
          {!!popular.data?.length && <><SectionTitle action={<MoreLink href="/ranking" />}>{t("인기 레시피")}</SectionTitle><FeedGrid items={popular.data} /></>}
        </>
      ) : results.loading ? (
        <div className="mt-6"><CardGridSkeleton /></div>
      ) : results.error ? (
        <div className="mt-6"><ErrorState error={results.error} onRetry={results.reload} /></div>
      ) : noResults ? (
        <>
          <div className="mt-6"><EmptyState emoji="🔍" title={t("딱 맞는 레시피가 없어요")} body={t("글자를 줄이거나 거르기를 풀어 봐요. 대신 비슷한 걸 골라 봤어요.")} /></div>
          <SectionTitle>{t("비슷한 레시피")}</SectionTitle>
          {similar.loading ? <CardGridSkeleton count={3} /> : similar.data?.length ? <FeedGrid items={similar.data.slice(0, 3)} /> : null}
        </>
      ) : results.data ? (
        <>
          <div className="mb-1 mt-6 flex items-start justify-between gap-2">
            <p className="pt-3 text-[15px] text-muted">{t("{n}개를 찾았어요", { n: results.data.total })}{servings ? ", " + t("재료비는 {n}명 기준으로 다시 계산했어요(추정)", { n: servings }) : ""}{maxKcal || sort === "KCAL_ASC" ? ", " + t("열량을 모르는 레시피는 빼거나 뒤로 보냈어요") : ""}</p>
            <div role="group" aria-label={t("보기 방식")} className="flex shrink-0">
              {(["list", "grid"] as const).map((l) => (
                <button key={l} type="button" onClick={() => chooseLayout(l)} aria-pressed={layout === l} aria-label={l === "list" ? t("목록으로 보기") : t("카드로 보기")}
                  className={`sd-press-icon flex h-12 w-12 items-center justify-center rounded-[14px] ${layout === l ? "text-sd-fg" : "text-sd-fg-subtle"}`}>
                  {l === "list" ? <ListIcon size={20} /> : <GridIcon size={20} />}
                </button>
              ))}
              {/* 나라 · 지역 거르기(어느 찾기 방식에서든) */}
              <button type="button" onClick={() => setRegionSheet(true)} aria-haspopup="dialog"
                aria-label={ctry ? `${t("나라·지역 고르기")}, ${placeName}${regionList.length ? `, ${regionList.map(regionLabel).join(", ")}` : ""}` : t("나라·지역 고르기")}
                className={`sd-press-icon relative flex h-12 w-12 items-center justify-center rounded-[14px] ${ctry ? "text-[var(--gold)]" : "text-sd-fg-subtle"}`}>
                <FilterIcon size={20} />
                {ctry && <span aria-hidden className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-[var(--gold)]" />}
              </button>
            </div>
          </div>
          {ctry && mode !== "country" && <div className="-mt-1 mb-1 flex flex-wrap">{placeChip}</div>}
          {/* 검색어로 찾은 결과에서 레시피를 고르면 최근 검색어 · 많이 찾는 레시피에 센다 */}
          <div onClickCapture={(e) => {
            if (!dq) return;
            const a = (e.target as HTMLElement).closest("a[href^='/recipes/']");
            const slug = a?.getAttribute("href")?.split("/")[2]?.split(/[?#]/)[0];
            const hit = slug ? shownItems.find((x) => x.slug === decodeURIComponent(slug)) : undefined;
            if (hit) rememberPick(dq, hit.id);
          }}>
            <FeedGrid items={shownItems} q={dq} layout={layout} />
          </div>
          {canMore && (
            <div className="mt-5 flex flex-col items-center gap-2">
              <SecondaryButton onClick={loadMore} disabled={moreBusy} className="w-full">
                {moreBusy ? t("불러오는 중…") : t("더 보기 ({shown} / {total})", { shown: shownItems.length, total: results.data.total })}
              </SecondaryButton>
              {moreError && <p role="alert" className="text-[14px] text-muted">{t("불러오지 못했어요. 다시 눌러 주세요.")}</p>}
            </div>
          )}
        </>
      ) : null}
    </Screen>
  );
}

function BigTile({ on, onClick, icon, label }: { on: boolean; onClick: () => void; icon: React.ReactNode; label: string }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on}
      className={`flex min-h-[84px] flex-col items-center justify-center gap-[7px] rounded-[20px] border p-2 text-center text-[14px] font-medium ${on ? "border-sd-stroke-brand bg-sd-brand-weak" : "border-transparent bg-stone"}`}>
      {icon}{label}
    </button>
  );
}

const toggle = <T,>(xs: T[], x: T) => (xs.includes(x) ? xs.filter((y) => y !== x) : [...xs, x]);

/** 제외 재료 · 식단 · 알레르기 · 재료비 · 음식 종류 · 조리법 · 열량 · 출처 · 인원 — 한 패널에 접어 둔다. */
function MoreFilters(p: {
  exclude: string[]; setExclude: (v: string[]) => void; diets: Diet[]; setDiets: (v: Diet[]) => void;
  allergenFree: Allergen[]; setAllergenFree: (v: Allergen[]) => void; maxCost: number | null; setMaxCost: (v: number | null) => void;
  course: Course | ""; setCourse: (v: Course | "") => void; servings: number | null; setServings: (v: number | null) => void; onReset: () => void;
  hideSponsored: boolean; setHideSponsored: (v: boolean) => void;
  method: CookingMethod | ""; setMethod: (v: CookingMethod | "") => void; maxKcal: number | null; setMaxKcal: (v: number | null) => void;
  source: Source | ""; setSource: (v: Source | "") => void;
}) {
  const [word, setWord] = useState("");
  function addWord(e: React.FormEvent) {
    e.preventDefault();
    const w = word.trim().replace(/,/g, "");
    if (w && !p.exclude.includes(w)) p.setExclude([...p.exclude, w]);
    setWord("");
  }
  return (
    <section id="more-filters" aria-label={t("자세히 거르기")} className="card anim-fade mt-4 space-y-5 p-[18px]">
      <div>
        <p className="mb-2 text-[15px] font-bold">{t("빼고 싶은 재료")}</p>
        <div className="flex flex-wrap gap-2">
          {p.exclude.map((w) => (
            <span key={w} className="inline-flex min-h-10 items-center gap-1 rounded-[14px] bg-stone pl-4 pr-1 text-[15px] font-semibold">
              {t("{name} 빼기", { name: w })}
              <button type="button" aria-label={t("{name} 다시 넣기", { name: w })} onClick={() => p.setExclude(p.exclude.filter((x) => x !== w))} className="flex h-10 w-10 items-center justify-center"><XIcon size={16} /></button>
            </span>
          ))}
        </div>
        <form onSubmit={addWord} className="mt-2 flex gap-2">
          <label className="flex-1"><span className="sr-only">{t("빼고 싶은 재료")}</span>
            <input value={word} onChange={(e) => setWord(e.target.value)} placeholder={t("예: 오이, 고수")} className={`${inputCls} !h-[50px]`} /></label>
          <button type="submit" className="h-12 rounded-[14px] bg-stone px-4 font-bold">{t("넣기")}</button>
        </form>
      </div>
      <div>
        <p className="mb-2 text-[15px] font-bold">{t("식단")}</p>
        <div className="flex flex-wrap gap-2">
          {DIETS.map((d) => <Chip soft key={d} selected={p.diets.includes(d)} onClick={() => p.setDiets(toggle(p.diets, d))}>{dietLabel[d]}</Chip>)}
        </div>
      </div>
      <details className="group" open={p.allergenFree.length > 0 || undefined}>
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between text-[15px] font-bold">
          {t("알레르기 없이")}{p.allergenFree.length ? ` (${p.allergenFree.length})` : ""}<span aria-hidden className="transition-transform group-open:rotate-180"><ChevronDown size={18} /></span>
        </summary>
        <p className="mb-2 text-[13px] text-muted">{t("식약처 알레르기 표시 대상 19종이에요. 고른 재료가 들어간 레시피는 빼고 보여 줘요.")}</p>
        <div className="flex flex-wrap gap-2">
          {ALLERGENS.map((a) => <Chip soft key={a} selected={p.allergenFree.includes(a)} onClick={() => p.setAllergenFree(toggle(p.allergenFree, a))}>{allergenLabel[a]}</Chip>)}
        </div>
      </details>
      <div>
        <p className="mb-2 flex items-center gap-2 text-[15px] font-bold">{t("1인분 재료비")} <EstimateTag /></p>
        <div className="flex flex-wrap gap-2">
          {COSTS.map((c) => <Chip soft key={c} selected={p.maxCost === c} onClick={() => p.setMaxCost(p.maxCost === c ? null : c)}>{t("{price} 이하", { price: won(c) })}</Chip>)}
        </div>
      </div>
      <div>
        <p className="mb-2 text-[15px] font-bold">{t("음식 종류")}</p>
        <div className="flex flex-wrap gap-2" role="group" aria-label={t("음식 종류")}>
          <Chip soft selected={!p.course} onClick={() => p.setCourse("")}>{t("모두")}</Chip>
          {[...MAIN_COURSES, ...COURSES.filter((c) => !MAIN_COURSES.includes(c))].map((c) => (
            <Chip soft key={c} selected={p.course === c} onClick={() => p.setCourse(p.course === c ? "" : c)}>{courseLabel[c]}</Chip>
          ))}
        </div>
      </div>
      <div>
        <p className="mb-2 text-[15px] font-bold">{t("조리법")}</p>
        <div className="flex flex-wrap gap-2" role="group" aria-label={t("조리법")}>
          <Chip soft selected={!p.method} onClick={() => p.setMethod("")}>{t("모두")}</Chip>
          {COOKING_METHODS.map((m) => <Chip soft key={m} selected={p.method === m} onClick={() => p.setMethod(p.method === m ? "" : m)}>{cookingMethodLabel[m]}</Chip>)}
        </div>
      </div>
      <div>
        <p className="mb-2 text-[15px] font-bold">{t("1인분 열량")}</p>
        <div className="flex flex-wrap gap-2" role="group" aria-label={t("1인분 열량")}>
          <Chip soft selected={!p.maxKcal} onClick={() => p.setMaxKcal(null)}>{t("상관없이")}</Chip>
          {KCAL_LIMITS.map((k) => <Chip soft key={k} selected={p.maxKcal === k} onClick={() => p.setMaxKcal(p.maxKcal === k ? null : k)}>{t("{n}kcal 이하", { n: k })}</Chip>)}
        </div>
        <p className="mt-2 text-[13px] text-muted">{t("식약처 공식 열량이 있으면 그 값으로, 없으면 재료로 추정한 값으로 걸러요. 열량을 모르는 레시피는 빠져요.")}</p>
      </div>
      <div>
        <p className="mb-2 text-[15px] font-bold">{t("출처")}</p>
        <div className="flex flex-wrap gap-2" role="group" aria-label={t("출처")}>
          <Chip soft selected={!p.source} onClick={() => p.setSource("")}>{t("전체")}</Chip>
          {(["PUBLIC", "CREATOR"] as Source[]).map((s) => <Chip soft key={s} selected={p.source === s} onClick={() => p.setSource(p.source === s ? "" : s)}>{recipeSourceLabel[s]}</Chip>)}
        </div>
        <p className="mt-2 text-[13px] text-muted">{t("공개 레시피는 식약처 공공데이터와 퍼블릭 도메인 레시피를 솥담이 정리한 거예요.")}</p>
      </div>
      <div className="flex flex-wrap items-end gap-4">
        <div>
          <span className="mb-2 block text-[15px] font-bold" id="servings-label">{t("인원")}</span>
          <div className="flex items-center rounded-[14px] bg-stone" role="group" aria-labelledby="servings-label">
            <button type="button" aria-label={t("한 명 줄이기")} disabled={!p.servings} onClick={() => p.setServings(p.servings && p.servings > 1 ? p.servings - 1 : null)} className="flex h-12 w-12 items-center justify-center disabled:opacity-30"><MinusIcon size={18} /></button>
            <span className="min-w-14 text-center font-bold" aria-live="polite">{p.servings ? t("{n}명", { n: p.servings }) : t("상관없음")}</span>
            <button type="button" aria-label={t("한 명 늘리기")} disabled={(p.servings ?? 0) >= 12} onClick={() => p.setServings((p.servings ?? 0) + 1)} className="flex h-12 w-12 items-center justify-center disabled:opacity-30"><PlusIcon size={18} /></button>
          </div>
        </div>
      </div>
      <div>
        <p className="mb-2 text-[15px] font-bold">{t("협찬 레시피")}</p>
        <Chip soft selected={p.hideSponsored} onClick={() => p.setHideSponsored(!p.hideSponsored)}>{p.hideSponsored && <CheckIcon size={14} />}{t("브랜드 협찬(광고) 레시피 빼고 보기")}</Chip>
      </div>
      <button type="button" onClick={p.onReset} className="min-h-12 text-[15px] font-semibold text-muted underline">{t("거르기 모두 풀기")}</button>
    </section>
  );
}

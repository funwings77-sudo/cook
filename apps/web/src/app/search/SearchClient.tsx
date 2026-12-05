"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import type { Allergen, Category, Course, Diet, Level, RecipeQueryV3 } from "@sotdam/shared";
import { categoryLabel, levelLabel, countryName } from "@sotdam/shared";
import type { RecipeQuery } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync, useDebounced } from "@/lib/hooks";
import { country, flag } from "@/lib/format";
import { Chip, Headline, Screen, SectionTitle, TopBar } from "@/components/ui";
import { CardGridSkeleton, EmptyState, ErrorState } from "@/components/states";
import { FeedGrid } from "@/components/FeedGrid";
import { ClockIcon, MinusIcon, PlusIcon, PotIcon, SearchIcon, XIcon } from "@/components/Icons";
import { ALLERGENS, COURSES, DIETS, allergenLabel, courseLabel, dietLabel } from "@/lib/labels";
import { EstimateTag } from "@/components/v3ui";
import { won } from "@sotdam/shared";

type Mode = "have" | "country" | "time" | null;
type Sort = NonNullable<RecipeQuery["sort"]>;
const TIMES = [15, 30, 60, 120];
const sortLabel: Record<Sort, string> = { VERIFIED: "검수 먼저", POPULAR: "인기 많은 순", NEW: "새로 올라온 순" };
const COSTS = [2000, 3000, 5000, 8000];
const list = (v: string | null) => (v ? v.split(",").filter(Boolean) : []);
const selectCls = "glass h-12 rounded-full px-4 text-[15px] font-semibold text-fg";

export function SearchClient() {
  const sp = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const { user, ready } = useAuth();

  const [q, setQ] = useState(sp.get("q") ?? "");
  const [mode, setMode] = useState<Mode>((sp.get("mode") as Mode) ?? null);
  const [ctry, setCtry] = useState<string | null>(sp.get("country"));
  const [maxMinutes, setMax] = useState<number | null>(sp.get("maxMinutes") ? Number(sp.get("maxMinutes")) : null);
  const [cat, setCat] = useState<Category | "">((sp.get("category") as Category) ?? "");
  const [lvl, setLvl] = useState<Level | "">((sp.get("level") as Level) ?? "");
  const [sort, setSort] = useState<Sort>("VERIFIED");
  // v3 거르기
  const [exclude, setExclude] = useState<string[]>(list(sp.get("exclude")));
  const [diets, setDiets] = useState<Diet[]>(list(sp.get("diets")) as Diet[]);
  const [allergenFree, setAllergenFree] = useState<Allergen[]>(list(sp.get("allergenFree")) as Allergen[]);
  const [maxCost, setMaxCost] = useState<number | null>(sp.get("maxCostKrw") ? Number(sp.get("maxCostKrw")) : null);
  const [course, setCourse] = useState<Course | "">((sp.get("course") as Course) ?? "");
  const [servings, setServings] = useState<number | null>(sp.get("servings") ? Number(sp.get("servings")) : null);
  // v4 향토 지역 · 협찬 빼기
  const [region, setRegion] = useState<string | null>(sp.get("region"));
  const [hideSponsored, setHideSponsored] = useState(sp.get("sponsored") === "false");
  const extraCount = exclude.length + diets.length + allergenFree.length + (maxCost ? 1 : 0) + (course ? 1 : 0) + (servings ? 1 : 0) + (hideSponsored ? 1 : 0);
  const [moreOpen, setMoreOpen] = useState(extraCount > 0);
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
    if (hideSponsored) p.set("sponsored", "false");
    const s = p.toString();
    router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false });
  }, [dq, mode, ctry, maxMinutes, cat, lvl, exclude, diets, allergenFree, maxCost, course, servings, region, hideSponsored, router, pathname]);

  const regions = useAsync(() => api.recipes.regions(ctry ?? undefined), [ctry], ready && mode === "country" && !!ctry);
  const active = !!(dq || ctry || region || maxMinutes || cat || lvl || extraCount || (mode === "have" && have.length));
  const query: RecipeQuery & RecipeQueryV3 = {
    q: dq || undefined, country: ctry ?? undefined, maxMinutes: maxMinutes ?? undefined,
    category: cat || undefined, level: lvl || undefined, have: have.length ? have : undefined, sort, size: 24,
    exclude: exclude.length ? exclude : undefined, diets: diets.length ? diets : undefined,
    allergenFree: allergenFree.length ? allergenFree : undefined, maxCostKrw: maxCost ?? undefined,
    course: course || undefined, servings: servings ?? undefined,
    region: region ?? undefined, sponsored: hideSponsored ? false : undefined,
  };
  const results = useAsync(() => api.recipes.search(query), [JSON.stringify(query)], ready && active);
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
    if (m !== "country") { setCtry(null); setRegion(null); }
    if (m !== "time") setMax(null);
  }

  return (
    <Screen>
      <TopBar back={false} title="찾기" />
      <Headline className="mt-2" soft="어떤 요리를" strong="찾아볼까요?" />
      <div className="sticky-band sticky top-0 z-30 -mx-[18px] px-[18px] pb-3 pt-4">
        <h2 className="sr-only">레시피 찾기</h2>
        <label className="glass flex h-14 items-center gap-3 rounded-full pl-5 pr-1 shadow-soft">
          <PotIcon size={22} className="shrink-0 text-muted" />
          <span className="sr-only">레시피 이름이나 재료</span>
          <input value={q} onChange={(e) => setQ(e.target.value)} type="search" inputMode="search" enterKeyHint="search"
            placeholder="김치볶음밥, ㄱㅊㅂㅇㅂ 처럼 초성도 돼요" className="h-full flex-1 bg-transparent text-[16px] outline-none placeholder:text-muted" />
          {q
            ? <button type="button" aria-label="지우기" onClick={() => setQ("")} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white text-ink shadow-soft dark:bg-glass-strong dark:text-fg"><XIcon size={20} /></button>
            : <span aria-hidden className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white text-ink shadow-soft dark:bg-glass-strong dark:text-fg"><SearchIcon size={20} /></span>}
        </label>
      </div>

      <div className="mt-2 grid grid-cols-3 gap-3">
        <BigTile on={mode === "have"} onClick={() => pickMode("have")} icon={<PotIcon size={28} />} label="가진 재료로" />
        <BigTile on={mode === "country"} onClick={() => pickMode("country")} icon={<span className="text-2xl" aria-hidden>🌏</span>} label="나라로" />
        <BigTile on={mode === "time"} onClick={() => pickMode("time")} icon={<ClockIcon size={28} />} label="시간으로" />
      </div>

      {mode === "have" && (
        <div className="mt-4">
          {!user ? (
            <p className="glass rounded-[22px] p-4 text-[15px]"><Link href="/login?next=/search" className="font-bold underline">로그인</Link>하고 <b>내 주방</b>에 가진 재료를 골라 두면 바로 찾아 줘요.</p>
          ) : pantry.loading ? <p className="text-muted">가진 재료를 불러오는 중이에요…</p>
            : pantry.error ? <ErrorState compact error={pantry.error} onRetry={pantry.reload} />
            : !have.length ? <p className="glass rounded-[22px] p-4 text-[15px]">아직 고른 재료가 없어요. <Link href="/kitchen" className="font-bold underline">내 주방</Link>에서 골라 봐요.</p>
            : <p className="text-[15px] text-muted">가진 재료 {have.length}개로 찾고 있어요: {have.slice(0, 6).join(", ")}{have.length > 6 ? " 등" : ""}</p>}
          <Link href="/kitchen/cook-now" className="glass mt-3 flex min-h-16 items-center gap-3 rounded-[22px] p-4 shadow-soft">
            <span aria-hidden className="text-2xl">🥕</span>
            <span className="flex-1">
              <span className="block font-bold">지금 만들 수 있는 요리 자세히 보기</span>
              <span className="block text-[13px] text-muted">냉장고·양념까지 적으면 바로 / 조금만 사면 / 장보면 으로 나눠 줘요. 로그인 없이도 돼요.</span>
            </span>
            <span aria-hidden className="text-muted">›</span>
          </Link>
        </div>
      )}
      {mode === "country" && (
        <div className="no-scrollbar -mx-[18px] mt-4 flex gap-2 overflow-x-auto px-[18px]">
          {Object.keys(countryName).map((c) => (
            <Chip key={c} selected={ctry === c} onClick={() => { setCtry(ctry === c ? null : c); setRegion(null); }}><span aria-hidden>{flag(c)}</span>{country(c)}</Chip>
          ))}
        </div>
      )}
      {mode === "country" && ctry && (
        <div className="mt-3" aria-label="향토 지역">
          <p className="mb-2 text-[15px] font-bold">{country(ctry)} 안에서 지역 고르기</p>
          {regions.loading ? <p className="text-[15px] text-muted">지역을 불러오는 중이에요…</p>
            : regions.error ? <ErrorState compact error={regions.error} onRetry={regions.reload} />
            : !regions.data?.length ? <p className="text-[15px] text-muted">이 나라는 아직 지역별로 나눈 레시피가 없어요.</p>
            : (
              <div className="flex flex-wrap gap-2">
                <Chip selected={!region} onClick={() => setRegion(null)}>모든 지역</Chip>
                {regions.data.map((r) => (
                  <Chip key={r.region} selected={region === r.region} onClick={() => setRegion(region === r.region ? null : r.region)}>
                    {r.region} <span className="text-[13px] opacity-70">{r.count}</span>
                  </Chip>
                ))}
              </div>
            )}
        </div>
      )}
      {mode === "time" && (
        <div className="mt-4 flex flex-wrap gap-2">
          {TIMES.map((t) => <Chip key={t} selected={maxMinutes === t} onClick={() => setMax(maxMinutes === t ? null : t)}>{t < 60 ? `${t}분 안에` : `${t / 60}시간 안에`}</Chip>)}
        </div>
      )}

      {/* 거르기는 3개까지만 */}
      <div className="mt-4 flex flex-wrap gap-2" aria-label="거르기">
        <select aria-label="종류" className={selectCls} value={cat} onChange={(e) => setCat(e.target.value as Category | "")}>
          <option value="">모든 종류</option>
          {(Object.keys(categoryLabel) as Category[]).map((c) => <option key={c} value={c}>{categoryLabel[c]}</option>)}
        </select>
        <select aria-label="난이도" className={selectCls} value={lvl} onChange={(e) => setLvl(e.target.value as Level | "")}>
          <option value="">모든 난이도</option>
          {(Object.keys(levelLabel) as Level[]).map((l) => <option key={l} value={l}>{levelLabel[l]}</option>)}
        </select>
        <select aria-label="정렬" className={selectCls} value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
          {(Object.keys(sortLabel) as Sort[]).map((s) => <option key={s} value={s}>{sortLabel[s]}</option>)}
        </select>
        <button type="button" onClick={() => setMoreOpen((o) => !o)} aria-expanded={moreOpen} aria-controls="more-filters"
          className={`h-12 rounded-full px-4 text-[15px] font-semibold ${extraCount ? "bg-inverse text-inverse-fg" : "border border-line"}`}>
          자세히 거르기{extraCount ? ` ${extraCount}` : ""}
        </button>
      </div>

      {moreOpen && (
        <MoreFilters
          exclude={exclude} setExclude={setExclude} diets={diets} setDiets={setDiets}
          allergenFree={allergenFree} setAllergenFree={setAllergenFree} maxCost={maxCost} setMaxCost={setMaxCost}
          course={course} setCourse={setCourse} servings={servings} setServings={setServings}
          hideSponsored={hideSponsored} setHideSponsored={setHideSponsored}
          onReset={() => { setExclude([]); setDiets([]); setAllergenFree([]); setMaxCost(null); setCourse(""); setServings(null); setHideSponsored(false); }} />
      )}

      {!active ? (
        <p className="mt-10 text-center text-muted">검색어를 쓰거나 위에서 하나를 골라 봐요.</p>
      ) : results.loading ? (
        <div className="mt-6"><CardGridSkeleton /></div>
      ) : results.error ? (
        <div className="mt-6"><ErrorState error={results.error} onRetry={results.reload} /></div>
      ) : noResults ? (
        <>
          <div className="mt-6"><EmptyState emoji="🔍" title="딱 맞는 레시피가 없어요" body="글자를 줄이거나 거르기를 풀어 봐요. 대신 비슷한 걸 골라 봤어요." /></div>
          <SectionTitle>비슷한 레시피</SectionTitle>
          {similar.loading ? <CardGridSkeleton count={3} /> : similar.data?.length ? <FeedGrid items={similar.data.slice(0, 3)} /> : null}
        </>
      ) : results.data ? (
        <>
          <p className="mb-3 mt-6 text-[15px] text-muted">{results.data.total}개를 찾았어요{servings ? ` · 재료비는 ${servings}명 기준으로 다시 계산했어요(추정)` : ""}</p>
          <FeedGrid items={results.data.items} q={dq} />
        </>
      ) : null}
    </Screen>
  );
}

function BigTile({ on, onClick, icon, label }: { on: boolean; onClick: () => void; icon: React.ReactNode; label: string }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on}
      className={`flex min-h-24 flex-col items-center justify-center gap-2 rounded-[28px] p-3 text-[15px] font-bold shadow-soft ${on ? "bg-inverse text-inverse-fg" : "glass"}`}>
      {icon}{label}
    </button>
  );
}

const toggle = <T,>(xs: T[], x: T) => (xs.includes(x) ? xs.filter((y) => y !== x) : [...xs, x]);

/** 제외 재료 · 식단 · 알레르기 · 재료비 · 식단 역할 · 인원 — 한 패널에 접어 둔다. */
function MoreFilters(p: {
  exclude: string[]; setExclude: (v: string[]) => void; diets: Diet[]; setDiets: (v: Diet[]) => void;
  allergenFree: Allergen[]; setAllergenFree: (v: Allergen[]) => void; maxCost: number | null; setMaxCost: (v: number | null) => void;
  course: Course | ""; setCourse: (v: Course | "") => void; servings: number | null; setServings: (v: number | null) => void; onReset: () => void;
  hideSponsored: boolean; setHideSponsored: (v: boolean) => void;
}) {
  const [word, setWord] = useState("");
  function addWord(e: React.FormEvent) {
    e.preventDefault();
    const w = word.trim().replace(/,/g, "");
    if (w && !p.exclude.includes(w)) p.setExclude([...p.exclude, w]);
    setWord("");
  }
  return (
    <section id="more-filters" aria-label="자세히 거르기" className="anim-fade mt-4 space-y-5 rounded-[22px] glass p-5">
      <div>
        <p className="mb-2 text-[15px] font-bold">빼고 싶은 재료</p>
        <div className="flex flex-wrap gap-2">
          {p.exclude.map((w) => (
            <span key={w} className="inline-flex min-h-10 items-center gap-1 rounded-full bg-stone pl-4 pr-1 text-[15px] font-semibold">
              {w} 빼기
              <button type="button" aria-label={`${w} 다시 넣기`} onClick={() => p.setExclude(p.exclude.filter((x) => x !== w))} className="flex h-10 w-10 items-center justify-center"><XIcon size={16} /></button>
            </span>
          ))}
        </div>
        <form onSubmit={addWord} className="mt-2 flex gap-2">
          <label className="flex-1"><span className="sr-only">빼고 싶은 재료</span>
            <input value={word} onChange={(e) => setWord(e.target.value)} placeholder="예: 오이, 고수" className="h-12 w-full rounded-[14px] border border-line bg-stone px-4 text-[16px] outline-none focus:border-fg" /></label>
          <button type="submit" className="h-12 rounded-full bg-stone px-4 font-bold">넣기</button>
        </form>
      </div>
      <div>
        <p className="mb-2 text-[15px] font-bold">식단</p>
        <div className="flex flex-wrap gap-2">
          {DIETS.map((d) => <Chip key={d} selected={p.diets.includes(d)} onClick={() => p.setDiets(toggle(p.diets, d))}>{dietLabel[d]}</Chip>)}
        </div>
      </div>
      <details className="group" open={p.allergenFree.length > 0 || undefined}>
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between text-[15px] font-bold">
          알레르기 없이{p.allergenFree.length ? ` (${p.allergenFree.length})` : ""}<span aria-hidden className="transition-transform group-open:rotate-180">⌄</span>
        </summary>
        <p className="mb-2 text-[13px] text-muted">식약처 알레르기 표시 대상 19종이에요. 고른 재료가 들어간 레시피는 빼고 보여 줘요.</p>
        <div className="flex flex-wrap gap-2">
          {ALLERGENS.map((a) => <Chip key={a} selected={p.allergenFree.includes(a)} onClick={() => p.setAllergenFree(toggle(p.allergenFree, a))}>{allergenLabel[a]}</Chip>)}
        </div>
      </details>
      <div>
        <p className="mb-2 flex items-center gap-2 text-[15px] font-bold">1인분 재료비 <EstimateTag /></p>
        <div className="flex flex-wrap gap-2">
          {COSTS.map((c) => <Chip key={c} selected={p.maxCost === c} onClick={() => p.setMaxCost(p.maxCost === c ? null : c)}>{won(c)} 이하</Chip>)}
        </div>
      </div>
      <div className="flex flex-wrap items-end gap-4">
        <label className="block">
          <span className="mb-2 block text-[15px] font-bold">식단 역할</span>
          <select className={selectCls} value={p.course} onChange={(e) => p.setCourse(e.target.value as Course | "")}>
            <option value="">모두</option>
            {COURSES.map((c) => <option key={c} value={c}>{courseLabel[c]}</option>)}
          </select>
        </label>
        <div>
          <span className="mb-2 block text-[15px] font-bold" id="servings-label">인원</span>
          <div className="flex items-center rounded-full bg-stone" role="group" aria-labelledby="servings-label">
            <button type="button" aria-label="한 명 줄이기" disabled={!p.servings} onClick={() => p.setServings(p.servings && p.servings > 1 ? p.servings - 1 : null)} className="flex h-12 w-12 items-center justify-center disabled:opacity-30"><MinusIcon size={18} /></button>
            <span className="min-w-14 text-center font-bold" aria-live="polite">{p.servings ? `${p.servings}명` : "상관없음"}</span>
            <button type="button" aria-label="한 명 늘리기" disabled={(p.servings ?? 0) >= 12} onClick={() => p.setServings((p.servings ?? 0) + 1)} className="flex h-12 w-12 items-center justify-center disabled:opacity-30"><PlusIcon size={18} /></button>
          </div>
        </div>
      </div>
      <div>
        <p className="mb-2 text-[15px] font-bold">협찬 레시피</p>
        <Chip selected={p.hideSponsored} onClick={() => p.setHideSponsored(!p.hideSponsored)}>{p.hideSponsored ? "✓ " : ""}브랜드 협찬(광고) 레시피 빼고 보기</Chip>
      </div>
      <button type="button" onClick={p.onReset} className="min-h-12 text-[15px] font-semibold text-muted underline">거르기 모두 풀기</button>
    </section>
  );
}

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import type { Course, RecipeCard, RecipeTheme, SearchAutocomplete, SearchTrending } from "@sotdam/shared";
import {
  addRecentSearch, cleanSearchTerm, COURSE_EMOJI, getLocale, intlLocale, METHOD_EMOJI, parseRecentSearches, removeRecentSearch, searchKey,
  splitSearchMatch, t, themeEmoji, themeLabel, type RecentSearch, type SearchBrowse,
} from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { readJson, writeJson } from "@/lib/storage";
import { country, flag, level, minutesText } from "@/lib/format";
import { COOKING_METHODS, cookingMethodLabel, courseLabel } from "@/lib/labels";
import { Cover } from "./Cover";
import { ArrowLeft, HomeIcon, SearchIcon, ShieldIcon, XIcon } from "./Icons";

/*
 * 찾기 검색 화면(검색창을 누르면 앱 폭 전체로 열린다).
 * - 비었을 때: 최근 검색어(기기에만, 끄기 가능) · 인기 검색어(최근 7일, 알약 칩 + 순위) · 많이 찾는 레시피(대표 사진) ·
 *   둘러보기(테마 · 음식 종류 · 조리법 아이콘 원 — 누르면 그 조건으로 바로 거른다)
 * - 쓰는 중: ‘검색어’ 검색(결과 수) · 키워드(맞는 최근 검색어 + 많이 찾은 말) · 재료 · 레시피(대표 사진) — 맞은 글자는 강조색
 * - 화면 언어(Accept-Language)마다 서버가 따로 맞추고 센다. 한글은 입력 도중("김ㅊ") · 초성으로도.
 * - 키보드: ↑↓ 고르기 · Enter 열기/찾기 · Esc 닫기. 한글 조합 중 Enter 는 무시(IME).
 */

const RECENT_KEY = "recentSearches";
const RECENT_OFF_KEY = "recentSearchesOff";
const DEBOUNCE_MS = 120;
const BROWSE_COURSES: Course[] = ["RICE", "SOUP", "SIDE", "MAIN", "NOODLE", "SALAD", "BREAD", "DESSERT", "DRINK", "PRESERVE"];

/** 자동완성 답을 잠깐 기억(같은 말로 돌아오면 바로) — 언어별 */
const acCache = new Map<string, SearchAutocomplete>();
const cacheKeyOf = (q: string) => `${getLocale()}|${searchKey(q)}`;
function remember(q: string, v: SearchAutocomplete) {
  acCache.set(cacheKeyOf(q), v);
  if (acCache.size > 60) acCache.delete(acCache.keys().next().value as string);
}

export function readRecentSearches(): RecentSearch[] { return parseRecentSearches(readJson<unknown>(RECENT_KEY, [])); }
const recentOff = () => readJson<boolean>(RECENT_OFF_KEY, false);

/** 검색어를 확정했을 때(최근 검색어에 넣고 인기 검색어에 센다) */
export function rememberSearch(q: string) {
  const term = cleanSearchTerm(q);
  if (!term) return;
  if (!recentOff()) writeJson(RECENT_KEY, addRecentSearch(readRecentSearches(), term));
  void api.search.log({ q: term }).catch(() => {});
}

/** 검색으로 레시피를 골랐을 때(많이 찾는 레시피에 센다) */
export function rememberPick(q: string, recipeId: number) {
  const term = cleanSearchTerm(q);
  if (term && !recentOff()) writeJson(RECENT_KEY, addRecentSearch(readRecentSearches(), term));
  void api.search.log({ q: term || undefined, recipeId }).catch(() => {});
}

/** 맞은 곳을 강조색으로(그대로 · 띄어쓰기 · 초성 · 입력 중인 글자) */
function Hl({ text, q }: { text: string; q: string }) {
  const parts = q ? splitSearchMatch(text, q) : null;
  if (!parts) return <>{text}</>;
  return <>{parts[0]}<mark className="bg-transparent font-bold text-[var(--gold)]">{parts[1]}</mark>{parts[2]}</>;
}

function Label({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-1 mt-5 flex min-h-8 items-center justify-between gap-2 first:mt-2">
      <h3 className="shrink-0 whitespace-nowrap text-[13px] font-semibold text-muted">{children}</h3>
      {right}
    </div>
  );
}

function BigLabel({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-2 mt-7 flex min-h-8 items-center justify-between gap-2 first:mt-3">
      <h3 className="shrink-0 whitespace-nowrap text-[17px] font-bold tracking-[-0.02em]">{children}</h3>
      {right}
    </div>
  );
}

type Opt = { id: string; run: () => void };

export function SearchBox({ value, onChange, onSearch, onBrowse, trailing, autoFocus }: {
  value: string;
  onChange: (v: string) => void;
  /** 검색어 확정(엔터 · 제안 누름) — 결과를 바로 보여 준다 */
  onSearch: (term: string) => void;
  /** 둘러보기(테마 · 음식 종류 · 조리법)를 골랐을 때 */
  onBrowse?: (b: SearchBrowse) => void;
  /** 찾기 화면 검색줄 오른쪽 버튼(비었을 때 — 예: 거르기) */
  trailing?: ReactNode;
  /** 열린 채로 시작(홈 검색줄에서 넘어올 때) */
  autoFocus?: boolean;
}) {
  const router = useRouter();
  const uid = useId().replace(/:/g, "");
  const listId = `sb-${uid}`;
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [recent, setRecent] = useState<RecentSearch[]>([]);
  const [off, setOff] = useState(false);
  const q = value.trim();
  const locale = getLocale();

  useEffect(() => { if (open) { setRecent(readRecentSearches()); setOff(recentOff()); } }, [open]);
  useEffect(() => { if (autoFocus) setOpen(true); }, [autoFocus]);
  // 열리면 입력창에 바로 커서
  useEffect(() => { if (open) requestAnimationFrame(() => inputRef.current?.focus()); }, [open]);
  // 열려 있는 동안 뒤 화면은 스크롤되지 않게
  useEffect(() => {
    if (!open) return;
    const el = document.documentElement;
    const prev = el.style.overflow;
    el.style.overflow = "hidden";
    return () => { el.style.overflow = prev; };
  }, [open]);

  // ── 자동완성(120ms 쉬었다가, 늦게 온 옛 답은 버린다) ──
  const [ac, setAc] = useState<SearchAutocomplete | null>(null);
  const [acLoading, setAcLoading] = useState(false);
  const [acError, setAcError] = useState(false);
  const seq = useRef(0);
  useEffect(() => {
    if (!open || !q) { setAcLoading(false); setAcError(false); if (!q) setAc(null); return; }
    const hit = acCache.get(cacheKeyOf(q));
    if (hit) { setAc(hit); setAcLoading(false); setAcError(false); return; }
    setAcLoading(true);
    const my = ++seq.current;
    const timer = setTimeout(() => {
      api.search.autocomplete(q, 6).then((r) => {
        remember(q, r);
        if (my === seq.current) { setAc(r); setAcError(false); }
      }).catch(() => { if (my === seq.current) setAcError(true); })
        .finally(() => { if (my === seq.current) setAcLoading(false); });
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [q, locale, open]);
  const acFresh = !!ac && searchKey(ac.q) === searchKey(q);
  const shownAc = acFresh ? ac : ac && acLoading ? ac : null; // 받는 동안은 옛 답을 흐리게 둔다

  // ── 인기 검색어 · 많이 찾는 레시피 · 테마(열었을 때, 언어별) ──
  const trending = useAsync<SearchTrending>(() => api.search.trending(), [locale], open, `trending:${locale}`);
  const themes = useAsync(() => api.recipes.themes(), [locale], open && !!onBrowse, `themes:${locale}:`);

  const close = useCallback(() => { setOpen(false); setActive(-1); }, []);
  const search = useCallback((term: string) => {
    const s = cleanSearchTerm(term);
    if (!s) return;
    rememberSearch(s);
    onChange(s);
    onSearch(s);
    close();
  }, [onChange, onSearch, close]);
  const openRecipe = useCallback((r: RecipeCard) => {
    rememberPick(q, r.id);
    close();
    router.push(`/recipes/${r.slug}`);
  }, [q, close, router]);
  const browse = useCallback((b: SearchBrowse) => { onBrowse?.(b); close(); }, [onBrowse, close]);

  function setRecentList(next: RecentSearch[]) { setRecent(next); writeJson(RECENT_KEY, next); }
  function toggleSave() { const next = !off; setOff(next); writeJson(RECENT_OFF_KEY, next); }

  // ── 보여 줄 것 ──
  const keywords = useMemo(() => {
    if (!q) return [] as { term: string; recent: boolean }[];
    const k = searchKey(q);
    const mine = off ? [] : recent.filter((r) => searchKey(r.q) !== k && splitSearchMatch(r.q, q)).slice(0, 2).map((r) => ({ term: r.q, recent: true }));
    const seen = new Set(mine.map((x) => searchKey(x.term)));
    const pop = acFresh && ac ? ac.terms.filter((x) => !seen.has(searchKey(x))).map((x) => ({ term: x, recent: false })) : [];
    return [...mine, ...pop];
  }, [q, recent, off, ac, acFresh]);
  const browseThemes = (themes.data ?? []).filter((x) => x.count > 0);

  // 키보드로 옮겨 다닐 줄(그린 순서 그대로)
  const opts: Opt[] = [];
  if (!q) {
    if (!off) recent.forEach((r, i) => opts.push({ id: `${listId}-r${i}`, run: () => search(r.q) }));
    trending.data?.terms.forEach((x, i) => opts.push({ id: `${listId}-t${i}`, run: () => search(x.term) }));
    trending.data?.recipes.forEach((r, i) => opts.push({ id: `${listId}-p${i}`, run: () => openRecipe(r) }));
  } else {
    opts.push({ id: `${listId}-all`, run: () => search(q) });
    keywords.forEach((x, i) => opts.push({ id: `${listId}-k${i}`, run: () => search(x.term) }));
    shownAc?.ingredients.forEach((x, i) => opts.push({ id: `${listId}-i${i}`, run: () => search(x.name) }));
    shownAc?.recipes.forEach((h, i) => opts.push({ id: `${listId}-h${i}`, run: () => openRecipe(h.recipe) }));
  }
  const activeId = active >= 0 && active < opts.length ? opts[active].id : undefined;
  useEffect(() => { setActive(-1); }, [q, open]);
  useEffect(() => { if (activeId) document.getElementById(activeId)?.scrollIntoView({ block: "nearest" }); }, [activeId]);

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    // 한글 조합 중(IME)의 Enter · 화살표는 글자 입력에 쓴다
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => (opts.length ? (a + 1) % opts.length : -1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => (opts.length ? (a <= 0 ? opts.length - 1 : a - 1) : -1)); }
    else if (e.key === "Enter") {
      e.preventDefault();
      if (active >= 0 && opts[active]) opts[active].run();
      else if (q) search(q);
    } else if (e.key === "Escape") { e.preventDefault(); close(); }
  }

  const hover = (id: string) => () => { const i = opts.findIndex((o) => o.id === id); if (i >= 0) setActive(i); };
  const rowCls = (id: string, extra = "") =>
    `-mx-3 flex min-h-12 cursor-pointer items-center gap-3 rounded-[14px] px-3 text-left ${activeId === id ? "bg-[var(--sd-color-bg-neutral-weak,rgba(255,255,255,0.07))]" : ""} ${extra}`;
  const status = open && q && acFresh && ac
    ? (ac.recipes.length || ac.ingredients.length || keywords.length ? t("자동완성 {n}개, 위아래 화살표로 골라요", { n: opts.length - 1 }) : t("맞는 자동완성이 없어요"))
    : "";

  const sheet = (
    <div role="dialog" aria-modal="true" aria-label={t("검색")} className="in-col anim-fade fixed inset-y-0 z-[55] flex flex-col bg-paper text-fg">
      {/* 머리: 뒤로 · 홈 · 제목 */}
      <header className="relative flex h-14 shrink-0 items-center px-2">
        <button type="button" onClick={close} aria-label={t("검색 닫기")} className="sd-press-icon flex h-12 w-12 items-center justify-center rounded-full"><ArrowLeft size={24} /></button>
        <Link href="/" onClick={close} aria-label={t("홈")} className="sd-press-icon flex h-12 w-12 items-center justify-center rounded-full"><HomeIcon size={22} /></Link>
        <h2 className="pointer-events-none absolute inset-x-0 text-center text-[17px] font-bold">{t("검색")}</h2>
      </header>

      {/* 검색창: 오른쪽 돋보기(강조색)로 찾기 */}
      <div className="shrink-0 px-5 pb-2 pt-1">
        <div className="flex h-14 items-center rounded-full border border-line bg-[var(--glass)] pl-5 pr-1 focus-within:border-[var(--gold)]">
          <label className="h-full flex-1">
            <span className="sr-only">{t("레시피 이름이나 재료")}</span>
            <input ref={inputRef} value={value} onChange={(e) => onChange(e.target.value)} onKeyDown={onKeyDown}
              type="search" inputMode="search" enterKeyHint="search" autoComplete="off" autoCorrect="off" spellCheck={false}
              role="combobox" aria-autocomplete="list" aria-expanded aria-controls={listId} aria-activedescendant={activeId}
              placeholder={t("레시피나 재료를 검색하세요")}
              className="h-full w-full bg-transparent text-[16px] !outline-none placeholder:text-muted [&::-webkit-search-cancel-button]:hidden" />
          </label>
          {value && (
            <button type="button" aria-label={t("지우기")} onClick={() => { onChange(""); inputRef.current?.focus(); }}
              className="flex h-12 w-10 shrink-0 items-center justify-center text-faint hover:text-fg"><XIcon size={18} /></button>
          )}
          <button type="button" aria-label={t("찾기")} onClick={() => (q ? search(q) : inputRef.current?.focus())}
            className="sd-press-icon flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-[var(--gold)]"><SearchIcon size={24} /></button>
        </div>
      </div>
      <p className="sr-only" aria-live="polite">{status}</p>

      <div id={listId} role="listbox" aria-label={t("검색 자동완성")} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-16">
        {!q ? (
          <>
            {/* 최근 검색어 */}
            <section role="group" aria-label={t("최근 검색어")}>
              <BigLabel right={!off && recent.length > 0
                ? <button type="button" onClick={() => setRecentList([])} className="min-h-10 text-[13px] text-muted hover:text-fg">{t("모두 지우기")}</button>
                : null}>{t("최근 검색어")}</BigLabel>
              {off ? <p className="text-[14px] text-muted">{t("최근 검색어 저장이 꺼져 있어요.")}</p>
                : recent.length === 0 ? <p className="text-[14px] text-muted">{t("최근 검색 내역이 없어요.")}</p>
                : (
                  <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
                    {recent.map((r, i) => {
                      const id = `${listId}-r${i}`;
                      return (
                        <span key={r.q} className={`inline-flex h-9 shrink-0 items-center rounded-full border pl-3.5 ${activeId === id ? "border-[var(--gold)]" : "border-line"}`}>
                          <span id={id} role="option" aria-selected={activeId === id} onClick={() => search(r.q)} onPointerEnter={hover(id)}
                            className="max-w-[10rem] cursor-pointer truncate text-[14px]">{r.q}</span>
                          <button type="button" tabIndex={-1} aria-label={t("{q} 지우기", { q: r.q })} onClick={() => setRecentList(removeRecentSearch(recent, r.q))}
                            className="flex h-9 w-8 items-center justify-center text-faint hover:text-fg"><XIcon size={13} /></button>
                        </span>
                      );
                    })}
                  </div>
                )}
              <div className="flex justify-end">
                <button type="button" onClick={toggleSave} className="min-h-9 text-[12px] text-faint hover:text-muted">{off ? t("검색어 저장 켜기") : t("검색어 저장 끄기")}</button>
              </div>
            </section>

            {/* 인기 검색어(알약 칩) */}
            <section role="group" aria-label={t("인기 검색어")}>
              <BigLabel right={trending.data ? (
                <span className="truncate text-[12px] text-faint">
                  {trending.data.basis === "SEARCHES"
                    ? t("최근 7일 · {time} 기준", { time: new Intl.DateTimeFormat(intlLocale(), { hour: "2-digit", minute: "2-digit" }).format(new Date(trending.data.updatedAt)) })
                    : t("추천 검색어")}
                </span>) : null}>{t("인기 검색어")}</BigLabel>
              {trending.loading ? (
                <div className="flex gap-2">{Array.from({ length: 4 }, (_, i) => <span key={i} className="h-9 w-24 shrink-0 animate-pulse rounded-full bg-[var(--line)]" />)}</div>
              ) : trending.error ? (
                <p className="text-[14px] text-muted">{t("인기 검색어를 불러오지 못했어요.")} <button type="button" onClick={trending.reload} className="font-semibold underline">{t("다시 시도")}</button></p>
              ) : trending.data?.terms.length ? (
                <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
                  {trending.data.terms.map((x, i) => {
                    const id = `${listId}-t${i}`;
                    const ch = x.change === "UP" ? t("{n}계단 올랐어요", { n: x.diff }) : x.change === "DOWN" ? t("{n}계단 내려갔어요", { n: x.diff }) : x.change === "NEW" ? t("새로 올랐어요") : "";
                    return (
                      <span key={x.term} id={id} role="option" aria-selected={activeId === id} aria-label={`${t("{n}위", { n: x.rank })}, ${x.term}${ch ? ", " + ch : ""}`}
                        onClick={() => search(x.term)} onPointerEnter={hover(id)}
                        className={`inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-[14px] font-semibold text-[var(--gold)] ${activeId === id ? "bg-[var(--gold)]/25" : "bg-[var(--gold)]/12"}`}>
                        <span className="tabular-nums opacity-70">{x.rank}</span>{x.term}
                        {x.change === "NEW" ? <span aria-hidden className="text-[10px] font-extrabold">N</span>
                          : x.change === "UP" ? <span aria-hidden className="text-[10px] text-[#ff7a59]">▲{x.diff}</span>
                          : x.change === "DOWN" ? <span aria-hidden className="text-[10px] text-[#6aa8ff]">▼{x.diff}</span> : null}
                      </span>
                    );
                  })}
                </div>
              ) : <p className="text-[14px] text-muted">{t("아직 인기 검색어가 없어요.")}</p>}
            </section>

            {/* 많이 찾는 레시피 */}
            {trending.data && trending.data.recipes.length > 0 && (
              <section role="group" aria-label={t("많이 찾는 레시피")}>
                <BigLabel>{t("많이 찾는 레시피")}</BigLabel>
                <div className="-mx-5 flex snap-x gap-3 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
                  {trending.data.recipes.map((r, i) => {
                    const id = `${listId}-p${i}`;
                    return (
                      <div key={r.id} id={id} role="option" aria-selected={activeId === id} aria-label={`${t("{n}위", { n: i + 1 })}, ${r.title}`}
                        onClick={() => openRecipe(r)} onPointerEnter={hover(id)} className="w-[104px] shrink-0 cursor-pointer snap-start">
                        <div className={`relative aspect-square w-full overflow-hidden rounded-[14px] ${activeId === id ? "ring-2 ring-[var(--gold)]" : ""}`}>
                          <Cover src={r.coverUrl} alt="" category={r.category} dish={r} iconSize={22} />
                          <span className={`absolute left-1.5 top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[11px] font-extrabold ${i < 3 ? "bg-[var(--gold)] text-black" : "bg-black/60 text-white"}`}>{i + 1}</span>
                        </div>
                        <p className="mt-1.5 line-clamp-2 text-[13px] font-semibold leading-[1.3]">{r.title}</p>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* 둘러보기: 아이콘 원 */}
            {onBrowse && (
              <section aria-label={t("둘러보기")}>
                <BigLabel>{t("둘러보기")}</BigLabel>
                {browseThemes.length > 0 && (
                  <BrowseRow title={t("테마")} items={browseThemes.map((x) => ({ key: x.theme, emoji: themeEmoji[x.theme] ?? "🏷️", label: themeLabel[x.theme as RecipeTheme] ?? x.theme, run: () => browse({ kind: "theme", value: x.theme }) }))} />
                )}
                <BrowseRow title={t("음식 종류")} items={BROWSE_COURSES.map((c) => ({ key: c, emoji: COURSE_EMOJI[c], label: courseLabel[c], run: () => browse({ kind: "course", value: c }) }))} />
                <BrowseRow title={t("조리법")} items={COOKING_METHODS.filter((m) => m !== "OTHER").map((m) => ({ key: m, emoji: METHOD_EMOJI[m as keyof typeof METHOD_EMOJI], label: cookingMethodLabel[m], run: () => browse({ kind: "method", value: m }) }))} />
              </section>
            )}
          </>
        ) : (
          <>
            {/* ‘검색어’ 검색 */}
            {(() => {
              const id = `${listId}-all`;
              const n = acFresh && ac ? ac.total : null;
              return (
                <div id={id} role="option" aria-selected={activeId === id} onClick={() => search(q)} onPointerEnter={hover(id)} className={rowCls(id, "mt-1")}>
                  <span className="min-w-0 flex-1 truncate text-[16px]">{t("‘{q}’ 검색", { q })}</span>
                  {n ? <span className="shrink-0 text-[13px] text-faint">{t("{n}개", { n: n.toLocaleString(intlLocale()) })}</span> : null}
                </div>
              );
            })()}

            {/* 키워드 */}
            {keywords.length > 0 && (
              <section role="group" aria-label={t("키워드")}>
                <Label>{t("키워드")}</Label>
                {keywords.map((x, i) => {
                  const id = `${listId}-k${i}`;
                  return (
                    <div key={x.term} id={id} role="option" aria-selected={activeId === id} onClick={() => search(x.term)} onPointerEnter={hover(id)} className={rowCls(id)}>
                      <span className="min-w-0 flex-1 truncate text-[16px]"><Hl text={x.term} q={q} /></span>
                      {x.recent && <span className="shrink-0 text-[12px] text-faint">{t("최근")}</span>}
                    </div>
                  );
                })}
              </section>
            )}

            {/* 재료(동그라미 그림) */}
            {shownAc && shownAc.ingredients.length > 0 && (
              <section role="group" aria-label={t("재료")} className={acFresh ? "" : "opacity-60"}>
                <Label>{t("재료")}</Label>
                {shownAc.ingredients.map((x, i) => {
                  const id = `${listId}-i${i}`;
                  return (
                    <div key={x.slug} id={id} role="option" aria-selected={activeId === id} onClick={() => search(x.name)} onPointerEnter={hover(id)} className={rowCls(id, "py-1.5")}>
                      <span className="relative h-12 w-12 shrink-0 overflow-hidden rounded-full"><Cover alt="" dish={{ title: x.name }} food={false} iconSize={14} /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[16px]"><Hl text={x.alias || x.name} q={q} /></span>
                        <span className="block truncate text-[13px] text-faint">{x.alias ? `${x.name} · ` : ""}{t("레시피 {n}개", { n: x.recipeCount.toLocaleString(intlLocale()) })}</span>
                      </span>
                    </div>
                  );
                })}
              </section>
            )}

            {/* 레시피(대표 사진) */}
            {shownAc && shownAc.recipes.length > 0 ? (
              <section role="group" aria-label={t("레시피")} className={acFresh ? "" : "opacity-60"}>
                <Label>{t("레시피")}</Label>
                {shownAc.recipes.map((h, i) => {
                  const id = `${listId}-h${i}`;
                  const r = h.recipe;
                  return (
                    <div key={r.id} id={id} role="option" aria-selected={activeId === id} onClick={() => openRecipe(r)} onPointerEnter={hover(id)} className={rowCls(id, "py-1.5")}>
                      <span className="relative h-12 w-12 shrink-0 overflow-hidden rounded-[12px]"><Cover src={r.coverUrl} alt="" category={r.category} dish={r} iconSize={14} /></span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1">
                          <span className="truncate text-[16px]">{h.match === "INGREDIENT" ? r.title : <Hl text={r.title} q={q} />}</span>
                          {r.verified && <ShieldIcon size={13} className="shrink-0 text-ok-soft" aria-label={t("전문가 검수")} />}
                        </span>
                        <span className="block truncate text-[13px] text-faint">
                          {h.match === "INGREDIENT" && h.ingredient
                            ? <>{t("재료")}: <Hl text={h.ingredient} q={q} /></>
                            : <><span aria-hidden>{flag(r.country)}</span> {country(r.country)} · {minutesText(r.minutes)} · {level(r.level)}</>}
                        </span>
                      </span>
                    </div>
                  );
                })}
              </section>
            ) : !shownAc && acLoading ? (
              <div className="mt-3 space-y-1">
                {Array.from({ length: 4 }, (_, i) => (
                  <div key={i} className="flex items-center gap-3 py-1.5">
                    <span className="h-12 w-12 shrink-0 animate-pulse rounded-[12px] bg-[var(--line)]" />
                    <span className="flex-1 space-y-2"><span className="block h-4 w-2/3 animate-pulse rounded bg-[var(--line)]" /><span className="block h-3 w-1/3 animate-pulse rounded bg-[var(--line)]" /></span>
                  </div>
                ))}
              </div>
            ) : acError && !shownAc ? (
              <p className="mt-4 text-[14px] text-muted">{t("자동완성을 불러오지 못했어요. 엔터를 누르면 바로 찾아요.")}</p>
            ) : acFresh && ac && !ac.recipes.length && !ac.ingredients.length && !keywords.length ? (
              <p className="mt-4 text-[14px] text-muted">{t("‘{q}’와 딱 맞는 자동완성이 없어요. 엔터를 누르면 비슷한 레시피를 찾아 줘요.", { q })}</p>
            ) : null}
          </>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* 찾기 화면의 검색줄: 누르면 검색 화면이 열린다 */}
      <div className="glass flex h-12 items-center gap-2 rounded-full pl-4 pr-0">
        <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-expanded={open}
          aria-label={value ? t("레시피 검색, 지금 검색어 {q}", { q: value }) : t("레시피 검색")}
          className="flex h-full min-w-0 flex-1 items-center gap-2 text-left">
          <SearchIcon size={20} className="shrink-0 text-muted" />
          <span className={`flex-1 truncate text-[15px] ${value ? "text-fg" : "text-muted"}`}>{value || t("레시피나 재료를 검색하세요")}</span>
        </button>
        {value
          ? <button type="button" aria-label={t("지우기")} onClick={() => onChange("")} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-fg"><XIcon size={20} /></button>
          : trailing}
      </div>
      {open && typeof document !== "undefined" && createPortal(sheet, document.body)}
    </>
  );
}

function BrowseRow({ title, items }: { title: string; items: { key: string; emoji: string; label: string; run: () => void }[] }) {
  return (
    <div className="mt-3">
      <p className="mb-2 text-[13px] font-semibold text-muted">{title}</p>
      <div className="-mx-5 flex gap-1 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
        {items.map((x) => (
          <button key={x.key} type="button" onClick={x.run} className="sd-press flex w-[68px] shrink-0 flex-col items-center gap-1.5 py-1">
            <span aria-hidden className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--glass)] text-[24px] ring-1 ring-[var(--line)]">{x.emoji}</span>
            <span className="line-clamp-2 text-center text-[12px] leading-[1.25]">{x.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

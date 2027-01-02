"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import type { Allergen, CookableQuery, CookableResult, CookingMethod, Course, Diet, PantryEntry, PantryZone } from "@sotdam/shared";
import { BASIC_SEASONINGS, COMMON_SEASONINGS, t, tk } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync, useDebounced } from "@/lib/hooks";
import { addToShopping } from "@/lib/storage";
import { errorMessage } from "@/lib/errors";
import { UNITS, ZONES, cleanEntry, daysLeft, guessZone, loadLocalPantry, loadPantryEntries, saveLocalPantry, savePantryEntries, zoneEmoji, zoneLabel } from "@/lib/pantry";
import { ALLERGENS, COOKING_METHODS, DIETS, MAIN_COURSES, allergenLabel, cookingMethodLabel, courseLabel, dietLabel } from "@/lib/labels";
import { Chip, IconCircle, Screen, SecondaryButton, inputCls } from "@/components/ui";
import { useToast } from "@/components/v3ui";
import { Sheet } from "@/components/Sheet";
import { Skeleton } from "@/components/states";
import { CheckIcon, ChevronDown, ChevronRight, ChevronUp, FridgeIcon, Glyph, Ic, MinusIcon, PlusIcon, SearchIcon, XIcon } from "@/components/Icons";
import { CookResults } from "./CookResults";
import { IngredientPickerSheet } from "./IngredientPickerSheet";

/** 화면 안의 재료 한 줄: 서버 모양(PantryEntry) + 알아보기 상태 */
export type Item = PantryEntry & {
  key: string;
  input?: string; // 사용자가 적은 말(알아본 이름과 다를 때 보여 줌)
  note?: "unknown" | "ambiguous";
  candidates?: { slug: string; name: string }[];
  checking?: boolean;
};

const QUICK = [tk("달걀"), tk("두부"), tk("양파"), tk("대파"), tk("김치"), tk("감자"), tk("돼지고기"), tk("밥")];
const TIMES = [15, 30, 60];
let seq = 0;
const newKey = () => `i${Date.now().toString(36)}${(seq++).toString(36)}`;
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const toggle = <T,>(xs: T[], x: T) => (xs.includes(x) ? xs.filter((y) => y !== x) : [...xs, x]);
const splitList = (txt: string) => txt.split(/[,，、;\n\r\t]+/).map((s) => s.trim()).filter(Boolean);

export function CookNowClient() {
  const sp = useSearchParams();
  const { user, ready } = useAuth();
  const toast = useToast();
  const initialZone = (ZONES as string[]).includes(sp.get("zone") ?? "") ? (sp.get("zone") as PantryZone) : "FRIDGE";

  // ── 재료 ──
  const [items, setItems] = useState<Item[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loadErr, setLoadErr] = useState<unknown>(null);
  const [tab, setTab] = useState<PantryZone>(initialZone);
  const [editing, setEditing] = useState<string | null>(null);
  const [saveText, setSaveText] = useState<string | null>(null);
  const dirty = useRef(false);
  const itemsRef = useRef(items);
  itemsRef.current = items;

  // ── 고르기 ──
  const [assumeBasics, setAssumeBasics] = useState(true);
  const [allowSubstitutes, setAllowSubstitutes] = useState(true);
  const [maxMissing, setMaxMissing] = useState(2);
  const [servings, setServings] = useState<number | null>(null);
  const [maxMinutes, setMaxMinutes] = useState<number | null>(null);
  const [exclude, setExclude] = useState<string[]>([]);
  const [diets, setDiets] = useState<Diet[]>([]);
  const [allergenFree, setAllergenFree] = useState<Allergen[]>([]);
  const [includeInventory, setIncludeInventory] = useState(true);
  // v6 음식 종류 · 조리법(고르지 않으면 모두)
  const [course, setCourse] = useState<Course | null>(null);
  const [method, setMethod] = useState<CookingMethod | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);

  // ── 불러오기: 로그인이면 내 냉장고, 아니면 이 기기에 적어 둔 것 ──
  const loadSaved = useCallback(() => {
    if (!ready) return;
    setLoaded(false); setLoadErr(null);
    if (!user) {
      setItems(loadLocalPantry().map((e) => ({ ...e, key: newKey() })));
      setLoaded(true);
      return;
    }
    loadPantryEntries().then(
      (r) => { setItems(r.entries.map((e) => ({ ...cleanEntry(e), key: newKey() }))); setLoaded(true); },
      (e) => { setLoadErr(e); setLoaded(true); },
    );
  }, [ready, user]);
  useEffect(() => { dirty.current = false; loadSaved(); }, [loadSaved]);

  // ── 저장(바꾼 뒤 0.8초): 로그인이면 서버, 아니면 이 기기에만 ──
  const entries = useMemo(() => items.map(cleanEntry), [items]);
  const entriesKey = JSON.stringify(entries);
  useEffect(() => {
    if (!loaded || !dirty.current) return;
    if (!user) { saveLocalPantry(entries); return; }
    if (loadErr) return; // 불러오지 못했으면 빈 목록으로 덮어쓰지 않는다
    setSaveText(t("저장하는 중…"));
    const tm = setTimeout(async () => {
      try { await savePantryEntries(entries); setSaveText(t("내 냉장고에 저장했어요")); }
      catch (e) { setSaveText(t("저장하지 못했어요: {msg}", { msg: errorMessage(e) })); }
    }, 800);
    return () => clearTimeout(tm);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entriesKey, loaded, user?.id, loadErr]);

  // 처음 열었을 때(아직 안 고침): 로그인이면 빈 items를 보내 서버가 저장된 냉장고+재고를 합쳐 보게 한다
  const [edited, setEdited] = useState(false);
  const change = useCallback((fn: (xs: Item[]) => Item[]) => { dirty.current = true; setEdited(true); setItems(fn); }, []);

  /** 적은 말들을 넣고, 재료 사전으로 알아본다(오타·다른 이름·외국어). */
  const addTexts = useCallback((texts: string[], zone: PantryZone) => {
    const cur = itemsRef.current;
    const uniq = texts
      .filter((tx, i) => texts.findIndex((x) => same(x, tx)) === i)
      .filter((tx) => !cur.some((x) => same(x.name, tx) || (x.input && same(x.input, tx))));
    if (!uniq.length) return;
    const fresh: Item[] = uniq.map((tx) => ({ key: newKey(), name: tx, input: tx, zone, checking: true }));
    change((xs) => [...xs, ...fresh.filter((f) => !xs.some((x) => same(x.name, f.name)))]);
    api.pantry.recognize(uniq).then((rs) => {
      change((xs) => {
        let next = xs.map((x) => {
          if (!x.checking || !x.input) return x;
          const r = rs.find((y) => same(y.input, x.input!));
          if (!r) return { ...x, checking: false };
          if (r.slug && r.name && r.confidence >= 0.6) return { ...x, name: r.name, slug: r.slug, checking: false, note: undefined, candidates: undefined };
          if (r.candidates.length) return { ...x, checking: false, note: "ambiguous" as const, candidates: r.candidates };
          return { ...x, checking: false, note: "unknown" as const };
        });
        // 알아본 이름이 이미 있는 재료와 같으면 하나만 남긴다
        next = next.filter((x, i) => next.findIndex((y) => same(y.name, x.name)) === i);
        return next;
      });
    }).catch(() => change((xs) => xs.map((x) => (x.checking ? { ...x, checking: false } : x))));
  }, [change]);

  const addPicked = useCallback((ing: { slug?: string; name: string }, zone: PantryZone) => {
    change((xs) => (xs.some((x) => same(x.name, ing.name)) ? xs : [...xs, { key: newKey(), name: ing.name, slug: ing.slug, zone }]));
  }, [change]);

  const remove = (key: string) => change((xs) => xs.filter((x) => x.key !== key));
  const update = (key: string, patch: Partial<Item>) => change((xs) => xs.map((x) => (x.key === key ? { ...x, ...patch } : x)));
  const toggleName = (name: string, zone: PantryZone) => {
    const hit = items.find((x) => same(x.name, name));
    if (hit) remove(hit.key); else addPicked({ name }, zone);
  };

  // ── 분석 ──
  const query: CookableQuery = useMemo(() => ({
    // 로그인 + 아직 안 고침: items를 비워 서버가 저장된 냉장고(+재고)를 합친다. 고친 뒤에는 화면 목록을 그대로 보낸다.
    items: user && !edited && !loadErr ? [] : entries,
    useSaved: !!user && !edited && !loadErr,
    limit: 50,
    includeInventory: user ? includeInventory : false,
    assumeBasics, allowSubstitutes, maxMissing,
    servings: servings ?? undefined, maxMinutes: maxMinutes ?? undefined,
    diets: diets.length ? diets : undefined, allergenFree: allergenFree.length ? allergenFree : undefined,
    exclude: exclude.length ? exclude : undefined,
    course: course ?? undefined, cookingMethod: method ?? undefined,
  }), [entries, edited, loadErr, user, includeInventory, assumeBasics, allowSubstitutes, maxMissing, servings, maxMinutes, diets, allergenFree, exclude, course, method]);
  const queryKey = JSON.stringify(query);
  const debouncedKey = useDebounced(queryKey, 600);
  const [result, setResult] = useState<CookableResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<unknown>(null);
  const reqId = useRef(0);
  const hasItems = entries.length > 0;

  const analyze = useCallback(async (key: string) => {
    const q = JSON.parse(key) as CookableQuery;
    if (!q.items?.length && !q.useSaved) { setResult(null); setErr(null); return; }
    const id = ++reqId.current;
    setBusy(true); setErr(null);
    try {
      const r = await api.pantry.cookable(q);
      if (id === reqId.current) setResult(r);
    } catch (e) {
      if (id === reqId.current) setErr(e);
    } finally {
      if (id === reqId.current) setBusy(false);
    }
  }, []);
  useEffect(() => { if (loaded) analyze(debouncedKey); }, [debouncedKey, loaded, analyze]);

  async function addShopping(lines: { name: string; amount?: string }[], from?: string) {
    if (!lines.length) return;
    if (!user) {
      const n = addToShopping(lines.map((l) => ({ ...l, from })));
      toast.show(n ? t("장보기 목록에 {n}개 담았어요", { n }) : t("이미 장보기 목록에 있어요"));
      return;
    }
    try {
      for (const l of lines) await api.shopping.add(l);
      toast.show(t("장보기 목록에 {n}개 담았어요", { n: lines.length }));
    } catch (e) { toast.show(errorMessage(e)); }
  }

  const counts = Object.fromEntries(ZONES.map((z) => [z, items.filter((x) => x.zone === z).length])) as Record<PantryZone, number>;
  const inTab = items.filter((x) => x.zone === tab);
  const edit = items.find((x) => x.key === editing) ?? null;
  const optCount = (servings ? 1 : 0) + (maxMinutes ? 1 : 0) + (allowSubstitutes ? 0 : 1) + (maxMissing !== 2 ? 1 : 0) + exclude.length + diets.length + allergenFree.length + (user && !includeInventory ? 1 : 0);

  return (
    <Screen>
      <header className="flex items-center gap-3 pt-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-[25px] font-semibold leading-[31px] tracking-[-0.9px]">{t("냉장고털기")}</h1>
          <p className="mt-1 truncate text-[14px] leading-5 text-muted">{t("우리 집 재료로 만들 수 있는 요리")}</p>
        </div>
        <IconCircle href="/kitchen" label={t("내 주방")}><Ic name="chef" size={20} exact /></IconCircle>
      </header>

      {!ready || !loaded ? <Skeleton className="mt-6 h-56" /> : (
        <>
          {loadErr != null && (
            <div role="alert" className="glass mt-4 rounded-[20px] p-4 text-[14px]">
              <p className="font-bold">{t("내 냉장고를 불러오지 못했어요.")}</p>
              <p className="text-muted">{errorMessage(loadErr)} {t("지금 적는 재료로 분석은 할 수 있지만 저장은 하지 않아요.")}</p>
              <button type="button" onClick={loadSaved} className="mt-2 min-h-12 rounded-[14px] bg-sage px-5 font-bold text-on-sage">{t("다시 불러오기")}</button>
            </div>
          )}

          {/* 두는 곳 탭 */}
          <div role="tablist" aria-label={t("두는 곳")} className="segment mt-5">
            {ZONES.map((z) => (
              <button key={z} role="tab" type="button" aria-selected={tab === z} aria-controls="zone-panel" onClick={() => setTab(z)}
                className="gap-1">
                {zoneLabel[z]}{counts[z] > 0 && <span className="text-[13px] text-muted">{counts[z]}</span>}
              </button>
            ))}
          </div>

          <section id="zone-panel" role="tabpanel" aria-label={zoneLabel[tab]} className="mt-[22px]">
            <ItemInput zone={tab} onAddTexts={addTexts} onPick={addPicked} have={(n) => items.some((x) => same(x.name, n))} />

            {tab === "SEASONING" && (
              <SeasoningPanel items={items} assumeBasics={assumeBasics} setAssumeBasics={setAssumeBasics} onToggle={(n) => toggleName(n, "SEASONING")} />
            )}

            <div className="mt-[26px]">
              <h2 className="sd-text-section">{t("{zone}에 있는 것 {n}개", { zone: zoneLabel[tab], n: inTab.length })}</h2>
              <p className="mb-2.5 mt-1 text-[14px] leading-5 text-muted">{t("누르면 양·기한을 적어요")}</p>
              {inTab.length === 0 ? (
                <p className="text-[14px] text-muted">{t("아직 없어요. 위에 적거나 골라 봐요.")}</p>
              ) : (
                <ul className="flex flex-wrap gap-2">
                  {inTab.map((it) => <ItemChip key={it.key} it={it} onOpen={() => setEditing(it.key)} onRemove={() => remove(it.key)} onPickCandidate={(c) => update(it.key, { name: c.name, slug: c.slug, note: undefined, candidates: undefined })} />)}
                </ul>
              )}
            </div>
          </section>

          {saveText && user && <p role="status" className="mt-2 text-[13px] text-muted">{saveText}</p>}

          {/* 어떤 요리(음식 종류·조리법) — 고르지 않아도 돼요 */}
          <div className="mt-[22px]" role="group" aria-labelledby="kind-label">
            <p id="kind-label" className="mb-1 text-[17px] font-semibold leading-[25px] tracking-[-0.5px]">{t("어떤 요리가 좋아요?")}</p>
            <div className="flex flex-wrap gap-x-2" aria-label={t("음식 종류")}>
              {MAIN_COURSES.map((c) => <Chip soft key={c} selected={course === c} onClick={() => setCourse(course === c ? null : c)}>{courseLabel[c]}</Chip>)}
            </div>
            <div className="mt-0.5 flex flex-wrap gap-x-2" aria-label={t("조리법")}>
              {COOKING_METHODS.map((m) => <Chip soft key={m} selected={method === m} onClick={() => setMethod(method === m ? null : m)}>{cookingMethodLabel[m]}</Chip>)}
            </div>
            <p className="mt-1.5 text-[14px] leading-5 text-muted">{t("고르지 않아도 돼요")}</p>
          </div>

          {/* 자세히 */}
          <div className="card mt-[22px] px-[18px] py-1.5">
            <button type="button" onClick={() => setMoreOpen((o) => !o)} aria-expanded={moreOpen} aria-controls="cook-options"
              className="flex min-h-[52px] w-full items-center justify-between text-[17px] font-semibold tracking-[-0.5px]">
              <span>{t("자세히")}{optCount ? <span className="ml-1.5 text-[#80590a]">{optCount}</span> : null}</span>{moreOpen ? <ChevronUp size={19} /> : <ChevronDown size={19} />}
            </button>
            {moreOpen && (
              <Options
                servings={servings} setServings={setServings} maxMinutes={maxMinutes} setMaxMinutes={setMaxMinutes}
                allowSubstitutes={allowSubstitutes} setAllowSubstitutes={setAllowSubstitutes} maxMissing={maxMissing} setMaxMissing={setMaxMissing}
                exclude={exclude} setExclude={setExclude} diets={diets} setDiets={setDiets} allergenFree={allergenFree} setAllergenFree={setAllergenFree}
                loggedIn={!!user} includeInventory={includeInventory} setIncludeInventory={setIncludeInventory} />
            )}
          </div>

          <div className="mt-3.5 flex items-center justify-between gap-2">
            <p className="text-[13px] leading-[18px] text-muted">{t("재료나 고르기를 바꾸면 알아서 다시 살펴봐요.")}</p>
            <button type="button" onClick={() => analyze(queryKey)} disabled={busy || (!hasItems && !query.useSaved)} className="inline-flex min-h-12 shrink-0 items-center gap-1.5 pl-2 text-[14px] font-medium disabled:opacity-40"><Ic name="refresh" size={16} exact />{busy ? t("살펴보는 중…") : t("다시 살펴보기")}</button>
          </div>

          {!hasItems && !(query.useSaved && (busy || err || (result && result.ready.length + result.almost.length + result.shopping.length > 0))) ? (
            <div className="glass mt-[18px] rounded-[22px] px-5 py-8 text-center">
              <div aria-hidden className="mx-auto flex h-[68px] w-[68px] items-center justify-center rounded-full bg-white"><FridgeIcon size={28} /></div>
              <p className="mt-2 text-[17px] font-extrabold">{t("냉장고에 뭐가 있나요?")}</p>
              <p className="mt-1 text-[15px] text-muted">{t("재료를 하나만 적어도 만들 수 있는 요리를 찾아 줘요. 자주 있는 재료부터 눌러 봐요.")}</p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {QUICK.map((n) => <Chip soft key={n} onClick={() => addPicked({ name: n }, guessZone(n))}>+ {t(n)}</Chip>)}
              </div>
            </div>
          ) : (
            <CookResults
              result={result} busy={busy} error={err} onRetry={() => analyze(queryKey)}
              maxMissing={maxMissing} allowSubstitutes={allowSubstitutes}
              onAllowSubstitutes={() => setAllowSubstitutes(true)} onRaiseMissing={() => setMaxMissing((m) => Math.min(5, m + 1))}
              onAddShopping={addShopping} />
          )}
          {!user && (
            <div className="mt-[22px] flex gap-[11px] rounded-[18px] bg-stone px-4 py-3.5 text-[14px] leading-[21px] text-muted"><Ic name="shield" size={19} exact className="mt-px shrink-0" /><p>
              {t("로그인하지 않아도 쓸 수 있어요. 적은 재료는 이 기기에만 남아요.")} <Link href="/login?next=/kitchen/cook-now" className="font-semibold text-fg underline">{t("로그인")}</Link>{t("하면 내 냉장고에 저장되고 재고도 같이 봐요.")}
            </p></div>
          )}
        </>
      )}

      <ItemSheet it={edit} onClose={() => setEditing(null)} onChange={(p) => edit && update(edit.key, p)} onRemove={() => { if (edit) remove(edit.key); setEditing(null); }} />
      {toast.node}
    </Screen>
  );
}

// ───────── 입력창: 자동 완성 + 자유 입력 + 여러 개 붙여 넣기 ─────────
function ItemInput({ zone, onAddTexts, onPick, have }: { zone: PantryZone; onAddTexts: (t: string[], z: PantryZone) => void; onPick: (i: { slug?: string; name: string }, z: PantryZone) => void; have: (name: string) => boolean }) {
  const [text, setText] = useState("");
  const [picker, setPicker] = useState(false);
  const [focus, setFocus] = useState(false);
  const dq = useDebounced(text.trim(), 250);
  const sugg = useAsync(() => api.ingredients.search(dq, 6), [dq], dq.length > 0 && !/[,\n]/.test(dq));
  const list = dq && sugg.data && text.trim() ? sugg.data : [];

  function submit() {
    const parts = splitList(text);
    if (parts.length) onAddTexts(parts, zone);
    setText("");
  }
  const placeholder = zone === "SEASONING" ? t("예: 굴소스, 들기름") : zone === "FREEZER" ? t("예: 냉동 만두, 새우") : zone === "ROOM" ? t("예: 감자, 양파, 라면") : t("예: 달걀, 두부, 김치");
  return (
    <div className="relative">
      <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="flex h-[54px] items-center rounded-[17px] border border-line bg-white pl-4 pr-[5px] focus-within:border-sage">
        <SearchIcon size={20} className="shrink-0" />
        <label className="h-full min-w-0 flex-1">
          <span className="sr-only">{t("{zone}에 넣을 재료", { zone: zoneLabel[zone] })}</span>
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder} enterKeyHint="done" autoComplete="off"
            onFocus={() => setFocus(true)} onBlur={() => setTimeout(() => setFocus(false), 150)}
            onPaste={(e) => {
              const txt = e.clipboardData.getData("text");
              const parts = splitList(txt);
              if (parts.length > 1) { e.preventDefault(); onAddTexts(parts, zone); setText(""); }
            }}
            role="combobox" aria-expanded={focus && list.length > 0} aria-controls="ing-suggest" aria-autocomplete="list"
            className="h-full w-full bg-transparent px-2.5 text-[16px] !outline-none placeholder:text-muted" />
        </label>
        <button type="submit" aria-label={t("넣기")} disabled={!text.trim()} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-sage text-on-sage"><PlusIcon size={18} /></button>
      </form>
      <p className="mt-2 text-[14px] leading-5 text-muted">{t("쉼표나 줄바꿈으로 여러 개를 한 번에 붙여 넣어도 돼요.")}</p>
      {/* 직접 적기 말고, 레시피에 쓰인 재료 목록에서 여러 개 고르기 */}
      <button type="button" onClick={() => setPicker(true)} aria-haspopup="dialog"
        className="sd-press mt-2.5 flex min-h-[72px] w-full items-center gap-[13px] rounded-[20px] border border-sd-stroke px-3 text-left text-[16px] font-semibold tracking-[-0.4px]">
        <span aria-hidden className="icon-tile"><Ic name="book" size={21} exact /></span><span className="flex-1">{t("레시피 재료에서 고르기")}</span>
        <ChevronRight size={18} className="shrink-0 text-[#a19d94]" />
      </button>
      <IngredientPickerSheet open={picker} onClose={() => setPicker(false)} zoneName={zoneLabel[zone]} seasoning={zone === "SEASONING"} have={have}
        onAdd={(ps) => ps.forEach((i) => onPick(i, zone))} />
      {focus && list.length > 0 && (
        <ul id="ing-suggest" role="listbox" aria-label={t("재료 사전에서 찾은 것")} className="absolute inset-x-0 top-[60px] z-20 overflow-hidden rounded-[20px] border border-line bg-paper shadow-soft">
          {list.map((ing) => (
            <li key={ing.slug} role="option" aria-selected={false}>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { onPick({ slug: ing.slug, name: ing.name }, zone); setText(""); }}
                className="flex min-h-12 w-full items-center justify-between gap-2 px-5 text-left text-[15px] font-semibold hover:bg-glass-strong">
                {ing.name}
                <span className="text-[13px] font-normal text-muted">{Object.values(ing.aliases ?? {}).flat().slice(0, 2).join(", ")}</span>
              </button>
            </li>
          ))}
          <li><button type="button" onMouseDown={(e) => e.preventDefault()} onClick={submit} className="flex min-h-12 w-full items-center px-5 text-left text-[14px] text-muted hover:bg-glass-strong">{t("‘{text}’ 그대로 넣기", { text: text.trim() })}</button></li>
        </ul>
      )}
    </div>
  );
}

// ───────── 재료 칩 ─────────
function ItemChip({ it, onOpen, onRemove, onPickCandidate }: { it: Item; onOpen: () => void; onRemove: () => void; onPickCandidate: (c: { slug: string; name: string }) => void }) {
  const left = daysLeft(it.bestBefore);
  const meta = [it.qty ? `${it.qty}${it.unit ? t(it.unit) : ""}` : "", left === null ? "" : left < 0 ? t("기한 지남") : left === 0 ? t("오늘까지") : t("{n}일 남음", { n: left })].filter(Boolean).join(", ");
  return (
    <li className="max-w-full">
      <span className={`inline-flex min-h-[44px] max-w-full items-center rounded-[14px] border bg-sd-brand-weak pl-1 ${left !== null && left <= 3 ? "border-tomato" : "border-sd-stroke-brand"}`}>
        <button type="button" onClick={onOpen} className="flex min-h-[42px] min-w-0 flex-col items-start justify-center rounded-[14px] py-1 pl-2.5 text-left">
          <span className="truncate text-[15px] font-medium">{it.name}{it.checking && <span className="ml-1 text-[13px] font-normal text-muted">{t("알아보는 중…")}</span>}</span>
          {(meta || (it.input && !same(it.input, it.name))) && (
            <span className="truncate text-[13px] text-muted">{it.input && !same(it.input, it.name) ? t("‘{input}’로 알아봤어요", { input: it.input }) : ""}{meta && it.input && !same(it.input, it.name) ? ", " : ""}{meta}</span>
          )}
        </button>
        <button type="button" aria-label={t("{name} 빼기", { name: it.name })} onClick={onRemove} className="flex h-[42px] w-10 shrink-0 items-center justify-center rounded-[14px] text-muted"><XIcon size={14} /></button>
      </span>
      {it.note === "unknown" && <p className="mt-1 px-3 text-[13px] text-muted">{t("사전에 없어요(이름으로 맞춰 볼게요)")}</p>}
      {it.note === "ambiguous" && it.candidates?.length ? (
        <div className="mt-1 px-1">
          <p className="px-2 text-[13px] text-muted">{t("어느 재료인가요?")}</p>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {it.candidates.map((c) => <button key={c.slug} type="button" onClick={() => onPickCandidate(c)} className="border border-line bg-white min-h-12 rounded-[15px] px-4 text-[14px] font-medium">{c.name}</button>)}
          </div>
        </div>
      ) : null}
    </li>
  );
}

// ───────── 양념 ─────────
function SeasoningPanel({ items, assumeBasics, setAssumeBasics, onToggle }: { items: Item[]; assumeBasics: boolean; setAssumeBasics: (v: boolean) => void; onToggle: (name: string) => void }) {
  const has = (n: string) => items.some((x) => same(x.name, n));
  const basics = BASIC_SEASONINGS as readonly string[];
  return (
    <div className="mt-4">
      <Switch checked={assumeBasics} onChange={setAssumeBasics} label={t("기본 양념은 있다고 보기")} sub={t("{list}은(는) 거의 늘 있으니 없다고 치지 않아요.", { list: BASIC_SEASONINGS.map((s) => t(s)).join(", ") })} />
      <p className="mb-2 mt-4 text-[14px] font-bold text-muted">{t("있는 양념을 눌러 골라요")}</p>
      <div className="grid grid-cols-3 gap-2">
        {COMMON_SEASONINGS.map((n) => {
          const on = has(n);
          const assumed = !on && assumeBasics && basics.includes(n);
          return (
            <button key={n} type="button" aria-pressed={on} onClick={() => onToggle(n)}
              className={`flex min-h-12 flex-col items-center justify-center rounded-[20px] px-1 text-[14px] font-semibold ${on ? "border border-sd-stroke-brand bg-sd-brand-weak" : assumed ? "border border-dashed border-[#b9a566] bg-white" : "border border-line bg-white"}`}>
              {on && <CheckIcon size={13} className="mr-1.5 inline" />}{t(n)}
              {assumed && <span className="text-[13px] font-normal text-muted">{t("있다고 봐요")}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Switch({ checked, onChange, label, sub, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; sub?: string; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={checked} disabled={disabled} onClick={() => onChange(!checked)}
      className="flex min-h-12 w-full items-center justify-between gap-3 text-left disabled:opacity-50">
      <span>
        <span className="block text-[15px] font-bold">{label}</span>
        {sub && <span className="block text-[13px] text-muted">{sub}</span>}
      </span>
      <span aria-hidden className={`relative h-[30px] w-[50px] shrink-0 rounded-[15px] transition-colors ${checked ? "bg-sage" : "bg-[#d6d3cc]"}`}>
        <span className={`absolute top-[3px] h-6 w-6 rounded-full bg-white transition-all ${checked ? "left-[23px]" : "left-[3px]"}`} />
      </span>
    </button>
  );
}

function Stepper({ label, value, text, onDec, onInc, decDisabled, incDisabled }: { label: string; value: number | null; text: string; onDec: () => void; onInc: () => void; decDisabled?: boolean; incDisabled?: boolean }) {
  const id = useId();
  return (
    <div>
      <span id={id} className="mb-2 block text-[15px] font-bold">{label}</span>
      <div role="group" aria-labelledby={id} className="flex items-center justify-between rounded-[15px] bg-stone" data-value={value ?? ""}>
        <button type="button" aria-label={t("{label} 줄이기", { label })} disabled={decDisabled} onClick={onDec} className="flex h-12 w-12 items-center justify-center disabled:opacity-30"><MinusIcon size={18} /></button>
        <span aria-live="polite" className="min-w-0 text-center text-[15px] font-medium">{text}</span>
        <button type="button" aria-label={t("{label} 늘리기", { label })} disabled={incDisabled} onClick={onInc} className="flex h-12 w-12 items-center justify-center disabled:opacity-30"><PlusIcon size={18} /></button>
      </div>
    </div>
  );
}

// ───────── 자세히 고르기 ─────────
function Options(p: {
  servings: number | null; setServings: (v: number | null) => void; maxMinutes: number | null; setMaxMinutes: (v: number | null) => void;
  allowSubstitutes: boolean; setAllowSubstitutes: (v: boolean) => void; maxMissing: number; setMaxMissing: (v: number) => void;
  exclude: string[]; setExclude: (v: string[]) => void; diets: Diet[]; setDiets: (v: Diet[]) => void;
  allergenFree: Allergen[]; setAllergenFree: (v: Allergen[]) => void;
  loggedIn: boolean; includeInventory: boolean; setIncludeInventory: (v: boolean) => void;
}) {
  const [word, setWord] = useState("");
  function addWord(e: React.FormEvent) {
    e.preventDefault();
    const ws = splitList(word).filter((w) => !p.exclude.includes(w));
    if (ws.length) p.setExclude([...p.exclude, ...ws]);
    setWord("");
  }
  return (
    <section id="cook-options" aria-label={t("자세히 고르기")} className="anim-fade space-y-5 pb-3.5 pt-1">
      <div className="grid grid-cols-2 gap-2.5">
        <Stepper label={t("인원")} value={p.servings} text={p.servings ? t("{n}명", { n: p.servings }) : t("상관없음")}
          decDisabled={!p.servings} onDec={() => p.setServings(p.servings && p.servings > 1 ? p.servings - 1 : null)}
          incDisabled={(p.servings ?? 0) >= 12} onInc={() => p.setServings((p.servings ?? 0) + 1)} />
        <Stepper label={t("빠져도 되는 재료 수")} value={p.maxMissing} text={t("{n}개까지", { n: p.maxMissing })}
          decDisabled={p.maxMissing <= 1} onDec={() => p.setMaxMissing(Math.max(1, p.maxMissing - 1))}
          incDisabled={p.maxMissing >= 5} onInc={() => p.setMaxMissing(Math.min(5, p.maxMissing + 1))} />
      </div>
      <div>
        <p className="mb-2 text-[15px] font-bold">{t("최대 시간")}</p>
        <div className="flex flex-wrap gap-2">
          <Chip soft selected={!p.maxMinutes} onClick={() => p.setMaxMinutes(null)}>{t("상관없이")}</Chip>
          {TIMES.map((m) => <Chip soft key={m} selected={p.maxMinutes === m} onClick={() => p.setMaxMinutes(p.maxMinutes === m ? null : m)}>{m < 60 ? t("{m}분 안에", { m }) : t("1시간 안에")}</Chip>)}
        </div>
      </div>
      <Switch checked={p.allowSubstitutes} onChange={p.setAllowSubstitutes} label={t("대체 재료 허용")} sub={t("없는 재료를 비슷한 재료로 바꿔서 맞춰 봐요(예: 생크림 → 우유+버터).")} />
      {p.loggedIn && <Switch checked={p.includeInventory} onChange={p.setIncludeInventory} label={t("재고 포함")} sub={t("내 주방 ‘재고’에 적어 둔 것도 가진 재료로 봐요.")} />}
      <div>
        <p className="mb-2 text-[15px] font-bold">{t("뺄 재료")}</p>
        {p.exclude.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-2">
            {p.exclude.map((w) => (
              <span key={w} className="inline-flex min-h-12 items-center gap-1 rounded-[14px] bg-stone pl-4 pr-1 text-[15px] font-medium">
                {t("{name} 빼기", { name: w })}
                <button type="button" aria-label={t("{name} 다시 넣기", { name: w })} onClick={() => p.setExclude(p.exclude.filter((x) => x !== w))} className="flex h-12 w-12 items-center justify-center"><XIcon size={16} /></button>
              </span>
            ))}
          </div>
        )}
        <form onSubmit={addWord} className="flex gap-2">
          <label className="flex-1"><span className="sr-only">{t("뺄 재료")}</span>
            <input value={word} onChange={(e) => setWord(e.target.value)} placeholder={t("예: 오이, 고수")} className={`${inputCls} h-12`} /></label>
          <SecondaryButton type="submit">{t("넣기")}</SecondaryButton>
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
        <div className="mt-1 flex flex-wrap gap-2">
          {ALLERGENS.map((a) => <Chip soft key={a} selected={p.allergenFree.includes(a)} onClick={() => p.setAllergenFree(toggle(p.allergenFree, a))}>{allergenLabel[a]}</Chip>)}
        </div>
      </details>
    </section>
  );
}

// ───────── 재료 하나 고치기 시트 ─────────
function ItemSheet({ it, onClose, onChange, onRemove }: { it: Item | null; onClose: () => void; onChange: (p: Partial<Item>) => void; onRemove: () => void }) {
  return (
    <Sheet open={!!it} onClose={onClose} title={it?.name ?? t("재료")}>
      {it && (
        <div className="space-y-5">
          <div>
            <p className="mb-2 text-[15px] font-bold">{t("양(선택)")}</p>
            <div className="flex gap-2">
              <label className="flex-1"><span className="sr-only">{t("양")}</span>
                <input type="number" inputMode="decimal" min={0} step="any" value={it.qty ?? ""} placeholder={t("예: 2")}
                  onChange={(e) => onChange({ qty: e.target.value === "" ? undefined : Number(e.target.value) })} className={inputCls} /></label>
              <label className="w-32"><span className="sr-only">{t("단위")}</span>
                <select value={it.unit ?? ""} onChange={(e) => onChange({ unit: (e.target.value || undefined) as Item["unit"] })} className={inputCls}>
                  <option value="">{t("단위")}</option>
                  {UNITS.map((u) => <option key={u} value={u}>{t(u)}</option>)}
                </select></label>
            </div>
            <p className="mt-1 text-[13px] text-muted">{t("양을 적으면 레시피에 충분한지도 봐요.")}</p>
          </div>
          <div>
            <label className="block">
              <span className="mb-2 block text-[15px] font-bold">{t("기한(선택)")}</span>
              <input type="date" value={it.bestBefore ?? ""} onChange={(e) => onChange({ bestBefore: e.target.value || undefined })} className={inputCls} />
            </label>
            <p className="mt-1 text-[13px] text-muted">{t("기한이 가까우면 이 재료를 쓰는 요리를 앞에 보여 줘요.")}</p>
          </div>
          <div>
            <p className="mb-2 text-[15px] font-bold">{t("두는 곳")}</p>
            <div className="segment">
              {ZONES.map((z) => (
                <button key={z} type="button" aria-pressed={it.zone === z} onClick={() => onChange({ zone: z })}
                  >{zoneLabel[z]}</button>
              ))}
            </div>
          </div>
          <div className="flex gap-2">
            <SecondaryButton onClick={onRemove} className="flex-1">{t("이 재료 빼기")}</SecondaryButton>
            <button type="button" onClick={onClose} className="min-h-12 flex-1 rounded-[14px] bg-sage px-5 font-bold text-on-sage">{t("다 했어요")}</button>
          </div>
        </div>
      )}
    </Sheet>
  );
}

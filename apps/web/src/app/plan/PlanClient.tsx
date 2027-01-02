"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Allergen, Diet, MealEntry, MealPlan, MealSlot, MealSuggestRequest, RecipeCard, ShoppingItem, ShoppingList } from "@sotdam/shared";
import { won, t, tk } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync, useDebounced } from "@/lib/hooks";
import { ALLERGENS, DIETS, MEAL_SLOTS, allergenLabel, dietLabel, mealSlotLabel } from "@/lib/labels";
import { CheckBox, Chip, IconCircle, PrimaryButton, Screen, SecondaryButton, TopBar, inputCls } from "@/components/ui";
import { minutesText } from "@/lib/format";
import { Sheet } from "@/components/Sheet";
import { ResultCard } from "@/components/Cards";
import { Cover } from "@/components/Cover";
import { ErrorState, LoginPrompt, Skeleton } from "@/components/states";
import { ActionError, EstimateTag, PageHead, useAction, useToast } from "@/components/v3ui";
import { CalendarIcon, ChevronDown, ChevronLeft, ChevronRight, Glyph, MinusIcon, PlusIcon, XIcon } from "@/components/Icons";

// ───────── 날짜 도우미(이 기기 시간 기준) ─────────
const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
function mondayOf(d: Date) { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); const wd = (x.getDay() + 6) % 7; x.setDate(x.getDate() - wd); return x; }
function addDays(s: string, n: number) { const [y, m, d] = s.split("-").map(Number); const x = new Date(y, m - 1, d); x.setDate(x.getDate() + n); return ymd(x); }
const WD = [tk("월"), tk("화"), tk("수"), tk("목"), tk("금"), tk("토"), tk("일")];
function dayLabel(s: string) { const [y, m, d] = s.split("-").map(Number); const x = new Date(y, m - 1, d); return `${m}/${d} ${t(WD[(x.getDay() + 6) % 7])}`; }

export function PlanClient() {
  const { user, ready } = useAuth();
  if (!ready) return <Screen><Skeleton className="h-64" /></Screen>;
  if (!user) {
    return (
      <Screen>
        <PageHead title={t("주간 식단")} soft={t("한 주 밥상을")} strong={t("미리 짜 둬요")} sub={t("한 주 밥상을 미리 짜고 장보기까지 한 번에 해요.")} />
        <div className="mt-6"><LoginPrompt what={t("한 주 식단을 짜고 장보기로 보낼 수 있어요")} next="/plan" /></div>
      </Screen>
    );
  }
  return <Signed />;
}

/** "12월 첫째 주": 그 주 목요일이 속한 달 기준 */
function weekLabel(monday: string) {
  const th = addDays(monday, 3);
  const [, m, d] = th.split("-").map(Number);
  const nth = [t("첫째"), t("둘째"), t("셋째"), t("넷째"), t("다섯째")][Math.ceil(d / 7) - 1];
  return t("{m}월 {nth} 주", { m, nth });
}
/** 지금 시각의 끼니 */
function currentSlot(): MealSlot {
  const h = new Date().getHours();
  return h < 10 ? "BREAKFAST" : h < 15 ? "LUNCH" : h < 21 ? "DINNER" : "SNACK";
}

function Signed() {
  const [week, setWeek] = useState(() => ymd(mondayOf(new Date())));
  const q = useAsync(() => api.mealPlan.get(week), [week]);
  const [plan, setPlan] = useState<MealPlan | null>(null);
  const [adding, setAdding] = useState<{ date: string; slot: MealSlot } | null>(null);
  const [cell, setCell] = useState<{ date: string; slot: MealSlot } | null>(null);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [suggested, setSuggested] = useState(false);
  const [nowSlot, setNowSlot] = useState<MealSlot | null>(null);
  const [today, setToday] = useState("");
  const act = useAction();
  const toast = useToast();
  const shop = useAsync(() => api.shopping.get(), []);
  const [list, setList] = useState<ShoppingList | null>(null);
  useEffect(() => { if (shop.data) setList(shop.data); }, [shop.data]);
  useEffect(() => { setPlan(null); }, [week]);
  useEffect(() => { if (q.data) setPlan(q.data); }, [q.data]);
  useEffect(() => { setNowSlot(currentSlot()); setToday(ymd(new Date())); }, []);

  const days = plan?.days ?? Array.from({ length: 7 }, (_, i) => ({ date: addDays(week, i), meals: [] as MealEntry[] }));
  const thisWeek = today !== "" && week === ymd(mondayOf(new Date()));
  const cellMeals = cell ? days.find((d) => d.date === cell.date)?.meals.filter((m) => m.slot === cell.slot) ?? [] : [];

  async function remove(e: MealEntry) {
    const res = await act.run(() => api.mealPlan.remove(e.id));
    if (res) setPlan(res);
  }
  async function toShopping() {
    const res = await act.run(() => api.mealPlan.toShopping(week));
    if (res) { setList(res); toast.show(t("장보기로 보냈어요, {n}개", { n: res.items.filter((i) => !i.checked).length })); }
  }
  async function toggleItem(it: ShoppingItem) {
    if (!list) return;
    setList({ ...list, items: list.items.map((x) => (x.id === it.id ? { ...x, checked: !x.checked } : x)) });
    const res = await act.run(() => api.shopping.update(it.id, { checked: !it.checked }));
    if (res) setList(res); else shop.reload();
  }

  const items = list?.items ?? [];
  const doneN = items.filter((i) => i.checked).length;
  const pct = items.length ? Math.round((doneN / items.length) * 100) : 0;

  return (
    <Screen>
      <TopBar back backHref="/" right={
        <IconCircle label={t("이번 주로")} onClick={() => setWeek(ymd(mondayOf(new Date())))}><CalendarIcon size={21} /></IconCircle>
      } />
      <h1 className="mt-2 text-[25px] font-semibold leading-[35px] tracking-[-0.9px]">{t("주간 식단")}</h1>
      <div className="mt-0.5 flex items-center gap-1">
        <button type="button" onClick={() => setWeek(addDays(week, -7))} aria-label={t("지난주")} className="-ml-3 flex h-12 w-12 items-center justify-center text-muted hover:text-fg"><ChevronLeft size={20} /></button>
        <p className="text-[15px] font-semibold text-muted" aria-live="polite">{weekLabel(week)} <span className="text-[13px] text-faint">{dayLabel(week)} ~ {dayLabel(addDays(week, 6))}</span></p>
        <button type="button" onClick={() => setWeek(addDays(week, 7))} aria-label={t("다음 주")} className="flex h-12 w-12 items-center justify-center text-muted hover:text-fg"><ChevronRight size={20} /></button>
      </div>
      <ActionError className="mt-2" error={act.error} />

      {suggested && plan && (
        <ResultCard className="mt-3" emoji="🗓️" title={t("식단을 짰어요")} summary={t("{n}개 레시피, 재료비 {price} (추정)", { n: plan.totals.recipes, price: won(plan.totals.costKrw) })}
          actions={<div className="grid grid-cols-2 gap-2"><SecondaryButton onClick={toShopping} disabled={act.busy}>{t("장보기로 보내기")}</SecondaryButton><SecondaryButton onClick={() => setSuggested(false)}>{t("닫기")}</SecondaryButton></div>} />
      )}

      {/* 날마다 한 줄: 정한 끼니는 카드, 빈 끼니는 점선 단추 */}
      {q.loading && !plan ? <Skeleton className="mt-5 h-80" /> : q.error && !plan ? <div className="mt-5"><ErrorState error={q.error} onRetry={q.reload} /></div> : (
        <ul className="mt-5 space-y-2">
          {days.map((d, i) => {
            const isToday = d.date === today;
            const slots = MEAL_SLOTS.map((slot) => ({ slot, meals: d.meals.filter((m) => m.slot === slot), now: thisWeek && isToday && nowSlot === slot, label: `${dayLabel(d.date)} ${mealSlotLabel[slot]}` }));
            const empty = slots.filter((x) => !x.meals.length);
            return (
              <li key={d.date} className="flex items-start gap-3.5">
                <div aria-hidden className={`w-[34px] shrink-0 rounded-[12px] py-1 text-center ${isToday ? "bg-sd-brand-weak" : ""}`}>
                  <span className="block text-[13px] leading-[18px] text-muted">{t(WD[i])}</span>
                  <span className="block text-[17px] font-semibold leading-[23px]">{Number(d.date.slice(8))}</span>
                </div>
                <div className="min-w-0 flex-1 space-y-2">
                  {slots.filter((x) => x.meals.length).map(({ slot, meals, now, label }) => (
                    <button key={slot} type="button" onClick={() => setCell({ date: d.date, slot })} aria-label={`${label}: ${meals.map((m) => m.recipe.title).join(", ")}`}
                      className={`sd-press flex w-full items-center gap-3 rounded-[18px] border py-2 pl-2 pr-3.5 text-left ${now ? "border-sage" : "border-line"}`}>
                      <span className="block h-[50px] w-[50px] shrink-0 overflow-hidden rounded-[13px]"><Cover src={meals[0].recipe.coverUrl} alt="" category={meals[0].recipe.category} iconSize={20} /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[13px] leading-[18px] text-muted">{mealSlotLabel[slot]}{now && `, ${t("지금")}`}</span>
                        <span className="block truncate text-[16px] font-semibold leading-[22px]">{meals[0].recipe.title}</span>
                      </span>
                      {meals.length > 1 && <span className="shrink-0 rounded-[9px] bg-sd-brand-weak px-2 text-[13px] font-semibold leading-6 text-[#80590a]">+{meals.length - 1}</span>}
                      <ChevronRight size={18} className="shrink-0 text-muted" />
                    </button>
                  ))}
                  {empty.length > 0 && (
                    <div className="flex gap-1.5">
                      {empty.map(({ slot, now, label }) => (
                        <button key={slot} type="button" onClick={() => setAdding({ date: d.date, slot })} aria-label={t("{label}에 넣기", { label })}
                          className={`flex h-12 min-w-0 flex-1 items-center justify-center gap-1 rounded-[15px] border-[1.5px] border-dashed px-1 text-[14px] text-muted hover:border-sage ${now ? "border-sage" : "border-[#cfcbc2]"}`}>
                          <PlusIcon size={14} className="shrink-0" /><span className="truncate">{mealSlotLabel[slot]}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {plan && !plan.totals.recipes && <p className="mt-3 text-center text-[14px] text-muted">{t("아직 비어 있어요. 빈 칸 ‘+’를 누르거나 ‘식단 제안 받기’로 한 번에 채워 봐요.")}</p>}

      {/* 합계와 제안 */}
      <section className="card mt-4 p-4" aria-labelledby="plan-total">
        <h2 id="plan-total" className="text-[17px] font-semibold">{t("이번 주 합계")}</h2>
        {plan ? (
          <dl className="mt-2 grid grid-cols-[1fr_auto] gap-y-1 text-[14px]">
            <dt className="text-muted">{t("레시피")}</dt><dd className="font-bold">{t("{n}개", { n: plan.totals.recipes })}</dd>
            <dt className="flex items-center gap-1 text-muted">{t("재료비")} <EstimateTag /></dt><dd className="font-bold">{won(plan.totals.costKrw)}</dd>
            {plan.totals.kcalPerDayAvg !== undefined && <><dt className="flex items-center gap-1 text-muted">{t("하루 평균 열량")} <EstimateTag /></dt><dd className="font-bold">{Math.round(plan.totals.kcalPerDayAvg)}kcal</dd></>}
          </dl>
        ) : <Skeleton className="mt-2 h-16" />}
        <div className="mt-3 grid grid-cols-2 gap-2">
          <PrimaryButton onClick={() => setSuggestOpen(true)} className="!h-12 !rounded-[15px] !text-[15px]">{t("식단 제안 받기")}</PrimaryButton>
          <SecondaryButton onClick={toShopping} disabled={act.busy || !plan?.totals.recipes} className=""><Glyph e="🛒" size={17} className="mr-1.5" />{t("장보기로 보내기")}</SecondaryButton>
        </div>
        {plan && plan.limits.suggestDays <= 1 && (
          <p className="mt-3 text-[13px] text-muted">{t("무료로는 하루치만 제안해요.")} <Link href="/pricing" className="font-semibold underline">{t("구독하면 7일치")}</Link>{t("를 한 번에 짜 줘요.")}</p>
        )}
      </section>

      {/* 장보기 리스트 */}
      <section className="card mt-4 p-4" aria-labelledby="plan-shop">
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <h2 id="plan-shop" className="text-[17px] font-semibold">{t("장보기 리스트")}</h2>
            <p className="text-[13px] text-muted">{items.length ? t("{total}개 중 {done}개 샀어요", { total: items.length, done: doneN }) : t("식단을 장보기로 보내면 여기에 모여요")}</p>
          </div>
          <ProgressRing pct={pct} />
        </div>
        {shop.loading && !list ? <Skeleton className="mt-3 h-32" /> : shop.error && !list ? <div className="mt-3"><ErrorState compact error={shop.error} onRetry={shop.reload} /></div>
          : !items.length ? null : (
            <ul className="mt-2 divide-y divide-line">
              {items.slice(0, 8).map((it) => (
                <li key={it.id}>
                  <button type="button" role="checkbox" aria-checked={it.checked} onClick={() => toggleItem(it)} className="flex min-h-12 w-full items-center gap-3 py-1 text-left">
                    <CheckBox checked={it.checked} />
                    <span className={`min-w-0 flex-1 truncate text-[15px] font-semibold ${it.checked ? "text-faint line-through" : ""}`}>{it.name}</span>
                    {it.amount && <span className={`text-[13px] ${it.checked ? "text-faint" : "text-muted"}`}>{it.amount}</span>}
                    {it.recipes.length > 0 && <span className="bg-stone min-w-6 rounded-[7px] px-1.5 text-center text-[13px] font-bold leading-5 text-muted" aria-label={t("요리 {n}개에 써요", { n: it.recipes.length })}>{it.recipes.length}</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        <Link href="/shopping" className="mt-1 inline-flex min-h-12 items-center gap-0.5 text-[14px] font-bold text-fg">{items.length > 8 ? t("전체 {n}개 보기", { n: items.length }) : t("장보기 화면으로")} <ChevronRight size={16} /></Link>
      </section>

      <CellSheet target={cell} meals={cellMeals} busy={act.busy} onClose={() => setCell(null)} onRemove={remove}
        onAdd={() => { const c = cell; setCell(null); setAdding(c); }} />
      <AddSheet target={adding} onClose={() => setAdding(null)} onAdded={(p) => { setPlan(p); setAdding(null); toast.show(t("식단에 넣었어요")); }} />
      <SuggestSheet open={suggestOpen} week={week} limit={plan?.limits.suggestDays ?? 7} onClose={() => setSuggestOpen(false)}
        onDone={(p) => { setPlan(p); setSuggestOpen(false); setSuggested(true); }} />
      {toast.node}
    </Screen>
  );
}

/** 진행 원(주황 호 + 가운데 %) */
function ProgressRing({ pct }: { pct: number }) {
  const r = 22, c = 2 * Math.PI * r;
  return (
    <span className="relative flex h-14 w-14 shrink-0 items-center justify-center" role="img" aria-label={t("{pct}% 샀어요", { pct })}>
      <svg width="56" height="56" viewBox="0 0 56 56" aria-hidden className="-rotate-90">
        <circle cx="28" cy="28" r={r} fill="none" stroke="var(--line)" strokeWidth="5" />
        <circle cx="28" cy="28" r={r} fill="none" stroke="var(--sage)" strokeWidth="5" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct / 100)} className="transition-[stroke-dashoffset] duration-500" />
      </svg>
      <span className="absolute text-[13px] font-extrabold">{pct}%</span>
    </span>
  );
}

/** 채워진 칸 누르면: 그 끼니의 레시피들(열기·빼기) + 더 넣기 */
function CellSheet({ target, meals, busy, onClose, onRemove, onAdd }: {
  target: { date: string; slot: MealSlot } | null; meals: MealEntry[]; busy: boolean; onClose: () => void; onRemove: (m: MealEntry) => void; onAdd: () => void;
}) {
  return (
    <Sheet open={!!target && meals.length > 0} onClose={onClose} title={target ? `${dayLabel(target.date)} ${mealSlotLabel[target.slot]}` : ""}>
      <ul className="card divide-y divide-line">
        {meals.map((m) => (
          <li key={m.id} className="flex items-center gap-2 p-2">
            <Link href={`/recipes/${m.recipe.slug}`} className="flex min-h-12 min-w-0 flex-1 items-center gap-3">
              <span className="h-12 w-12 shrink-0 overflow-hidden rounded-full"><Cover src={m.recipe.coverUrl} alt="" category={m.recipe.category} iconSize={16} /></span>
              <span className="min-w-0"><span className="block truncate text-[15px] font-bold">{m.recipe.title}</span><span className="text-[13px] text-muted">{t("{n}인분", { n: m.servings })}, {minutesText(m.recipe.minutes)}</span></span>
            </Link>
            <button type="button" onClick={() => onRemove(m)} disabled={busy} aria-label={t("{name} 빼기", { name: m.recipe.title })} className="flex h-12 w-12 shrink-0 items-center justify-center text-muted disabled:opacity-40"><XIcon size={18} /></button>
          </li>
        ))}
      </ul>
      <div className="mt-4"><SecondaryButton onClick={onAdd} className="w-full "><PlusIcon size={18} /> {t("이 끼니에 더 넣기")}</SecondaryButton></div>
    </Sheet>
  );
}

function Stepper({ label, value, set, min = 1, max = 12, unit = "" }: { label: string; value: number; set: (n: number) => void; min?: number; max?: number; unit?: string }) {
  return (
    <div>
      <span className="mb-1 block text-[15px] font-bold">{label}</span>
      <div className="inline-flex items-center rounded-[14px] bg-stone">
        <button type="button" aria-label={t("{label} 줄이기", { label })} disabled={value <= min} onClick={() => set(value - 1)} className="flex h-12 w-12 items-center justify-center disabled:opacity-30"><MinusIcon size={18} /></button>
        <span className="min-w-12 text-center font-bold" aria-live="polite">{value}{unit}</span>
        <button type="button" aria-label={t("{label} 늘리기", { label })} disabled={value >= max} onClick={() => set(value + 1)} className="flex h-12 w-12 items-center justify-center disabled:opacity-30"><PlusIcon size={18} /></button>
      </div>
    </div>
  );
}

function AddSheet({ target, onClose, onAdded }: { target: { date: string; slot: MealSlot } | null; onClose: () => void; onAdded: (p: MealPlan) => void }) {
  const [text, setText] = useState("");
  const [servings, setServings] = useState(2);
  const dq = useDebounced(text.trim(), 300);
  const q = useAsync(() => api.recipes.search({ q: dq || undefined, size: 8, sort: dq ? undefined : "POPULAR" }), [dq, !!target], !!target);
  const act = useAction();
  async function add(r: RecipeCard) {
    if (!target) return;
    const p = await act.run(() => api.mealPlan.add({ date: target.date, slot: target.slot, recipeId: r.id, servings }));
    if (p) { setText(""); onAdded(p); }
  }
  return (
    <Sheet open={!!target} onClose={onClose} title={target ? `${dayLabel(target.date)} ${mealSlotLabel[target.slot]}` : t("넣기")}>
      <label className="block"><span className="sr-only">{t("레시피 찾기")}</span>
        <input className={inputCls} value={text} onChange={(e) => setText(e.target.value)} type="search" placeholder={t("레시피 이름 (비우면 인기 레시피)")} /></label>
      <div className="mt-3"><Stepper label={t("인분")} value={servings} set={setServings} /></div>
      <ActionError className="mt-2" error={act.error} />
      <div className="mt-3">
        {q.loading ? <Skeleton className="h-48" /> : q.error ? <ErrorState compact error={q.error} onRetry={q.reload} />
          : !q.data?.items.length ? <p className="text-[15px] text-muted">{t("맞는 레시피가 없어요.")}</p> : (
            <ul className="divide-y divide-line card">
              {q.data.items.map((r) => (
                <li key={r.id}>
                  <button type="button" onClick={() => add(r)} disabled={act.busy} className="flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left disabled:opacity-50">
                    <span className="h-11 w-11 shrink-0 overflow-hidden rounded-[10px]"><Cover src={r.coverUrl} alt="" category={r.category} iconSize={16} /></span>
                    <span className="min-w-0 flex-1 truncate font-semibold">{r.title}</span>
                    <span className="text-[14px] font-bold">{t("넣기")}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
      </div>
    </Sheet>
  );
}

const STYLES: { v: NonNullable<MealSuggestRequest["style"]>; label: string; sub: string }[] = [
  { v: "KOREAN_SET", label: tk("밥·국·반찬"), sub: tk("한식 밥상 조합") },
  { v: "ONE_DISH", label: tk("한 그릇"), sub: tk("덮밥·면·볶음밥") },
  { v: "MIXED", label: tk("섞어서"), sub: tk("골고루") },
];
const toggle = <T,>(xs: T[], x: T) => (xs.includes(x) ? xs.filter((y) => y !== x) : [...xs, x]);

function SuggestSheet({ open, week, limit, onClose, onDone }: { open: boolean; week: string; limit: number; onClose: () => void; onDone: (p: MealPlan) => void }) {
  const [style, setStyle] = useState<NonNullable<MealSuggestRequest["style"]>>("KOREAN_SET");
  const [days, setDays] = useState(Math.min(7, Math.max(1, limit)));
  const [slots, setSlots] = useState<MealSlot[]>(["DINNER"]);
  const [people, setPeople] = useState(2);
  const [maxMinutes, setMaxMinutes] = useState<number | null>(null);
  const [budget, setBudget] = useState<number | null>(null);
  const [diets, setDiets] = useState<Diet[]>([]);
  const [allergens, setAllergens] = useState<Allergen[]>([]);
  const [usePantry, setUsePantry] = useState(true);
  const [replace, setReplace] = useState(false);
  const act = useAction();
  useEffect(() => { setDays((d) => Math.min(d, Math.max(1, limit))); }, [limit]);

  async function submit() {
    const p = await act.run(() => api.mealPlan.suggest({
      weekStart: week, days, slots: slots.length ? slots : ["DINNER"], people, maxMinutes: maxMinutes ?? undefined,
      budgetPerMealKrw: budget ?? undefined, diets: diets.length ? diets : undefined, allergenFree: allergens.length ? allergens : undefined,
      usePantry, replace, style,
    }));
    if (p) onDone(p);
  }

  return (
    <Sheet open={open} onClose={onClose} title={t("식단 제안 받기")}>
      <div className="space-y-5">
        <div>
          <p className="mb-2 text-[15px] font-bold">{t("어떤 밥상이요?")}</p>
          <div className="grid grid-cols-3 gap-2">
            {STYLES.map((s) => (
              <button key={s.v} type="button" aria-pressed={style === s.v} onClick={() => setStyle(s.v)}
                className={`min-h-16 rounded-[17px] p-2 text-center ${style === s.v ? "border border-sage bg-sage text-on-sage" : "border border-line bg-stone"}`}>
                <span className="block font-bold">{t(s.label)}</span><span className="block text-[13px] opacity-75">{t(s.sub)}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap gap-5">
          <Stepper label={t("며칠")} value={days} set={setDays} max={Math.max(1, Math.min(7, limit))} unit={t("일")} />
          <Stepper label={t("몇 명")} value={people} set={setPeople} unit={t("명")} />
        </div>
        {limit <= 1 && <p className="-mt-3 text-[13px] text-muted">{t("무료로는 하루치만 제안해요.")} <Link href="/pricing" className="font-semibold underline">{t("구독하면 7일치")}</Link></p>}
        <div>
          <p className="mb-2 text-[15px] font-bold">{t("끼니")}</p>
          <div className="flex flex-wrap gap-2">{MEAL_SLOTS.map((s) => <Chip key={s} selected={slots.includes(s)} onClick={() => setSlots(toggle(slots, s))}>{mealSlotLabel[s]}</Chip>)}</div>
        </div>
        <div>
          <p className="mb-2 text-[15px] font-bold">{t("조리 시간")}</p>
          <div className="flex flex-wrap gap-2">{[null, 20, 30, 60].map((m) => <Chip key={String(m)} selected={maxMinutes === m} onClick={() => setMaxMinutes(m)}>{m ? t("{n}분 안에", { n: m }) : t("상관없음")}</Chip>)}</div>
        </div>
        <div>
          <p className="mb-2 flex items-center gap-2 text-[15px] font-bold">{t("한 끼 재료비")} <EstimateTag /></p>
          <div className="flex flex-wrap gap-2">{[null, 5000, 10000, 15000].map((b) => <Chip key={String(b)} selected={budget === b} onClick={() => setBudget(b)}>{b ? t("{price} 이하", { price: won(b) }) : t("상관없음")}</Chip>)}</div>
        </div>
        <div>
          <p className="mb-2 text-[15px] font-bold">{t("식단")}</p>
          <div className="flex flex-wrap gap-2">{DIETS.map((d) => <Chip key={d} selected={diets.includes(d)} onClick={() => setDiets(toggle(diets, d))}>{dietLabel[d]}</Chip>)}</div>
        </div>
        <details className="group">
          <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between text-[15px] font-bold">{t("알레르기 없이")}{allergens.length ? ` (${allergens.length})` : ""}<span aria-hidden className="transition-transform group-open:rotate-180"><ChevronDown size={18} /></span></summary>
          <div className="flex flex-wrap gap-2">{ALLERGENS.map((a) => <Chip key={a} selected={allergens.includes(a)} onClick={() => setAllergens(toggle(allergens, a))}>{allergenLabel[a]}</Chip>)}</div>
        </details>
        <label className="flex min-h-12 items-center justify-between gap-3">
          <span><span className="block font-bold">{t("가진 재료 먼저 쓰기")}</span><span className="block text-[13px] text-muted">{t("냉장고에 있는 재료로 만들 수 있는 걸 앞에 둬요.")}</span></span>
          <input type="checkbox" checked={usePantry} onChange={(e) => setUsePantry(e.target.checked)} className="h-6 w-6" />
        </label>
        <label className="flex min-h-12 items-center justify-between gap-3">
          <span><span className="block font-bold">{t("이미 넣은 칸도 바꾸기")}</span><span className="block text-[13px] text-muted">{t("끄면 빈칸만 채워요.")}</span></span>
          <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} className="h-6 w-6" />
        </label>
        <ActionError error={act.error} planReason={t("무료로는 하루치 식단만 제안해요. 구독하면 7일치를 한 번에 짜 줘요.")} />
        <PrimaryButton onClick={submit} disabled={act.busy}>{act.busy ? t("짜는 중…") : t("{n}일 식단 짜기", { n: days })}</PrimaryButton>
      </div>
    </Sheet>
  );
}


"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Allergen, Diet, MealEntry, MealPlan, MealSlot, MealSuggestRequest, RecipeCard } from "@sotdam/shared";
import { won } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync, useDebounced } from "@/lib/hooks";
import { ALLERGENS, DIETS, MEAL_SLOTS, allergenLabel, dietLabel, mealSlotLabel } from "@/lib/labels";
import { Chip, PrimaryButton, Screen, SecondaryButton, inputCls } from "@/components/ui";
import { Sheet } from "@/components/Sheet";
import { SplitView } from "@/components/SplitView";
import { ResultCard } from "@/components/Cards";
import { Cover } from "@/components/Cover";
import { ErrorState, LoginPrompt, Skeleton } from "@/components/states";
import { ActionError, EstimateTag, PageHead, useAction, useToast } from "@/components/v3ui";
import { MinusIcon, PlusIcon, XIcon } from "@/components/Icons";

// ───────── 날짜 도우미(이 기기 시간 기준) ─────────
const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
function mondayOf(d: Date) { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); const wd = (x.getDay() + 6) % 7; x.setDate(x.getDate() - wd); return x; }
function addDays(s: string, n: number) { const [y, m, d] = s.split("-").map(Number); const x = new Date(y, m - 1, d); x.setDate(x.getDate() + n); return ymd(x); }
const WD = ["월", "화", "수", "목", "금", "토", "일"];
function dayLabel(s: string) { const [y, m, d] = s.split("-").map(Number); const x = new Date(y, m - 1, d); return `${m}/${d} ${WD[(x.getDay() + 6) % 7]}`; }

export function PlanClient() {
  const { user, ready } = useAuth();
  if (!ready) return <Screen><Skeleton className="h-64" /></Screen>;
  if (!user) {
    return (
      <Screen>
        <PageHead title="주간 식단" sub="한 주 밥상을 미리 짜고 장보기까지 한 번에 해요." />
        <div className="mt-6"><LoginPrompt what="한 주 식단을 짜고 장보기로 보낼 수 있어요" next="/plan" /></div>
      </Screen>
    );
  }
  return <Signed />;
}

function Signed() {
  const [week, setWeek] = useState(() => ymd(mondayOf(new Date())));
  const q = useAsync(() => api.mealPlan.get(week), [week]);
  const [plan, setPlan] = useState<MealPlan | null>(null);
  const [adding, setAdding] = useState<{ date: string; slot: MealSlot } | null>(null);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [suggested, setSuggested] = useState(false);
  const act = useAction();
  const toast = useToast();
  useEffect(() => { setPlan(null); }, [week]);
  useEffect(() => { if (q.data) setPlan(q.data); }, [q.data]);

  const days = plan?.days ?? Array.from({ length: 7 }, (_, i) => ({ date: addDays(week, i), meals: [] as MealEntry[] }));
  const today = ymd(new Date());

  async function remove(e: MealEntry) {
    const res = await act.run(() => api.mealPlan.remove(e.id));
    if (res) setPlan(res);
  }
  async function toShopping() {
    const res = await act.run(() => api.mealPlan.toShopping(week));
    if (res) toast.show(`장보기로 보냈어요 · ${res.items.filter((i) => !i.checked).length}개`);
  }

  const pane = (
    <div className="space-y-4">
      <section className="rounded-[22px] border border-line p-5">
        <h2 className="font-extrabold">이번 주 합계</h2>
        {plan ? (
          <dl className="mt-2 grid grid-cols-[1fr_auto] gap-y-1 text-[15px]">
            <dt className="text-muted">레시피</dt><dd className="font-bold">{plan.totals.recipes}개</dd>
            <dt className="flex items-center gap-1 text-muted">재료비 <EstimateTag /></dt><dd className="font-bold">{won(plan.totals.costKrw)}</dd>
            {plan.totals.kcalPerDayAvg !== undefined && <><dt className="flex items-center gap-1 text-muted">하루 평균 열량 <EstimateTag /></dt><dd className="font-bold">{Math.round(plan.totals.kcalPerDayAvg)}kcal</dd></>}
          </dl>
        ) : <Skeleton className="mt-2 h-16" />}
        <div className="mt-4 space-y-2">
          <PrimaryButton onClick={() => setSuggestOpen(true)}>식단 제안 받기</PrimaryButton>
          <SecondaryButton onClick={toShopping} disabled={act.busy || !plan?.totals.recipes} className="w-full">🛒 장보기로 보내기</SecondaryButton>
        </div>
        {plan && plan.limits.suggestDays <= 1 && (
          <p className="mt-3 text-[13px] text-muted">무료로는 하루치만 제안해요. <Link href="/pricing" className="font-semibold underline">구독하면 7일치</Link>를 한 번에 짜 줘요.</p>
        )}
      </section>
    </div>
  );

  return (
    <Screen className="lg:max-w-6xl">
      <PageHead title="주간 식단" sub="칸을 눌러 레시피를 넣거나, 조건을 주고 제안을 받아요." />
      <div className="mt-4 flex items-center gap-2">
        <button type="button" onClick={() => setWeek(addDays(week, -7))} className="min-h-12 rounded-[20px] bg-stone px-4 font-bold" aria-label="지난주">‹ 지난주</button>
        <p className="flex-1 text-center font-bold">{dayLabel(week)} ~ {dayLabel(addDays(week, 6))}</p>
        <button type="button" onClick={() => setWeek(addDays(week, 7))} className="min-h-12 rounded-[20px] bg-stone px-4 font-bold" aria-label="다음 주">다음 주 ›</button>
      </div>
      <ActionError className="mt-3" error={act.error} />
      <div className="mt-4">
        <SplitView paneLabel="합계와 제안" pane={pane} paneFirst>
          {suggested && plan && (
            <ResultCard className="mb-4" emoji="🗓️" title="식단을 짰어요" summary={`${plan.totals.recipes}개 레시피 · 재료비 ${won(plan.totals.costKrw)} (추정)`}
              actions={<div className="grid grid-cols-2 gap-2"><SecondaryButton onClick={toShopping} disabled={act.busy}>장보기로 보내기</SecondaryButton><SecondaryButton onClick={() => setSuggested(false)}>닫기</SecondaryButton></div>} />
          )}
          {q.loading && !plan ? <Skeleton className="h-96" /> : q.error && !plan ? <ErrorState error={q.error} onRetry={q.reload} /> : (
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4 min-[1800px]:grid-cols-7">
              {days.map((d) => (
                <section key={d.date} aria-label={dayLabel(d.date)} className={`rounded-[22px] border p-3 ${d.date === today ? "border-fg" : "border-line"}`}>
                  <h2 className="px-1 text-[15px] font-extrabold">{dayLabel(d.date)}{d.date === today && <span className="ml-1 text-[12px] font-bold text-muted">오늘</span>}</h2>
                  <div className="mt-2 space-y-2">
                    {MEAL_SLOTS.filter((s) => s !== "SNACK" || d.meals.some((m) => m.slot === "SNACK")).map((slot) => {
                      const meals = d.meals.filter((m) => m.slot === slot);
                      return (
                        <div key={slot}>
                          <p className="px-1 text-[12px] font-bold text-muted">{mealSlotLabel[slot]}</p>
                          {meals.map((m) => (
                            <div key={m.id} className="mt-1 flex items-center gap-2 rounded-[14px] bg-stone p-1.5">
                              <Link href={`/recipes/${m.recipe.slug}`} className="flex min-w-0 flex-1 items-center gap-2">
                                <span className="h-10 w-10 shrink-0 overflow-hidden rounded-[10px]"><Cover src={m.recipe.coverUrl} alt="" category={m.recipe.category} iconSize={16} /></span>
                                <span className="min-w-0"><span className="line-clamp-2 block text-[13px] font-semibold leading-tight">{m.recipe.title}</span><span className="text-[12px] text-muted">{m.servings}인분</span></span>
                              </Link>
                              <button type="button" onClick={() => remove(m)} aria-label={`${m.recipe.title} 빼기`} className="flex h-12 w-10 shrink-0 items-center justify-center text-muted"><XIcon size={16} /></button>
                            </div>
                          ))}
                          <button type="button" onClick={() => setAdding({ date: d.date, slot })} className="mt-1 min-h-12 w-full rounded-[14px] border border-dashed border-line text-[13px] font-semibold text-muted hover:text-fg">+ 넣기</button>
                        </div>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          )}
          {plan && !plan.totals.recipes && <p className="mt-4 text-center text-[15px] text-muted">아직 비어 있어요. ‘식단 제안 받기’로 한 번에 채워 봐요.</p>}
        </SplitView>
      </div>
      <AddSheet target={adding} onClose={() => setAdding(null)} onAdded={(p) => { setPlan(p); setAdding(null); toast.show("식단에 넣었어요"); }} />
      <SuggestSheet open={suggestOpen} week={week} limit={plan?.limits.suggestDays ?? 7} onClose={() => setSuggestOpen(false)}
        onDone={(p) => { setPlan(p); setSuggestOpen(false); setSuggested(true); }} />
      {toast.node}
    </Screen>
  );
}

function Stepper({ label, value, set, min = 1, max = 12, unit = "" }: { label: string; value: number; set: (n: number) => void; min?: number; max?: number; unit?: string }) {
  return (
    <div>
      <span className="mb-1 block text-[15px] font-bold">{label}</span>
      <div className="inline-flex items-center rounded-[20px] bg-stone">
        <button type="button" aria-label={`${label} 줄이기`} disabled={value <= min} onClick={() => set(value - 1)} className="flex h-12 w-12 items-center justify-center disabled:opacity-30"><MinusIcon size={18} /></button>
        <span className="min-w-12 text-center font-bold" aria-live="polite">{value}{unit}</span>
        <button type="button" aria-label={`${label} 늘리기`} disabled={value >= max} onClick={() => set(value + 1)} className="flex h-12 w-12 items-center justify-center disabled:opacity-30"><PlusIcon size={18} /></button>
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
    <Sheet open={!!target} onClose={onClose} title={target ? `${dayLabel(target.date)} ${mealSlotLabel[target.slot]}` : "넣기"}>
      <label className="block"><span className="sr-only">레시피 찾기</span>
        <input className={inputCls} value={text} onChange={(e) => setText(e.target.value)} type="search" placeholder="레시피 이름 (비우면 인기 레시피)" /></label>
      <div className="mt-3"><Stepper label="인분" value={servings} set={setServings} /></div>
      <ActionError className="mt-2" error={act.error} />
      <div className="mt-3">
        {q.loading ? <Skeleton className="h-48" /> : q.error ? <ErrorState compact error={q.error} onRetry={q.reload} />
          : !q.data?.items.length ? <p className="text-[15px] text-muted">맞는 레시피가 없어요.</p> : (
            <ul className="divide-y divide-line rounded-[22px] border border-line">
              {q.data.items.map((r) => (
                <li key={r.id}>
                  <button type="button" onClick={() => add(r)} disabled={act.busy} className="flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left disabled:opacity-50">
                    <span className="h-11 w-11 shrink-0 overflow-hidden rounded-[10px]"><Cover src={r.coverUrl} alt="" category={r.category} iconSize={16} /></span>
                    <span className="min-w-0 flex-1 truncate font-semibold">{r.title}</span>
                    <span className="text-[14px] font-bold">넣기</span>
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
  { v: "KOREAN_SET", label: "밥·국·반찬", sub: "한식 밥상 조합" },
  { v: "ONE_DISH", label: "한 그릇", sub: "덮밥·면·볶음밥" },
  { v: "MIXED", label: "섞어서", sub: "골고루" },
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
    <Sheet open={open} onClose={onClose} title="식단 제안 받기">
      <div className="space-y-5">
        <div>
          <p className="mb-2 text-[15px] font-bold">어떤 밥상이요?</p>
          <div className="grid grid-cols-3 gap-2">
            {STYLES.map((s) => (
              <button key={s.v} type="button" aria-pressed={style === s.v} onClick={() => setStyle(s.v)}
                className={`min-h-16 rounded-[20px] p-2 text-center ${style === s.v ? "bg-inverse text-inverse-fg" : "bg-stone"}`}>
                <span className="block font-bold">{s.label}</span><span className="block text-[12px] opacity-75">{s.sub}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap gap-5">
          <Stepper label="며칠" value={days} set={setDays} max={Math.max(1, Math.min(7, limit))} unit="일" />
          <Stepper label="몇 명" value={people} set={setPeople} unit="명" />
        </div>
        {limit <= 1 && <p className="-mt-3 text-[13px] text-muted">무료로는 하루치만 제안해요. <Link href="/pricing" className="font-semibold underline">구독하면 7일치</Link></p>}
        <div>
          <p className="mb-2 text-[15px] font-bold">끼니</p>
          <div className="flex flex-wrap gap-2">{MEAL_SLOTS.map((s) => <Chip key={s} selected={slots.includes(s)} onClick={() => setSlots(toggle(slots, s))}>{mealSlotLabel[s]}</Chip>)}</div>
        </div>
        <div>
          <p className="mb-2 text-[15px] font-bold">조리 시간</p>
          <div className="flex flex-wrap gap-2">{[null, 20, 30, 60].map((m) => <Chip key={String(m)} selected={maxMinutes === m} onClick={() => setMaxMinutes(m)}>{m ? `${m}분 안에` : "상관없음"}</Chip>)}</div>
        </div>
        <div>
          <p className="mb-2 flex items-center gap-2 text-[15px] font-bold">한 끼 재료비 <EstimateTag /></p>
          <div className="flex flex-wrap gap-2">{[null, 5000, 10000, 15000].map((b) => <Chip key={String(b)} selected={budget === b} onClick={() => setBudget(b)}>{b ? `${won(b)} 이하` : "상관없음"}</Chip>)}</div>
        </div>
        <div>
          <p className="mb-2 text-[15px] font-bold">식단</p>
          <div className="flex flex-wrap gap-2">{DIETS.map((d) => <Chip key={d} selected={diets.includes(d)} onClick={() => setDiets(toggle(diets, d))}>{dietLabel[d]}</Chip>)}</div>
        </div>
        <details className="group">
          <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between text-[15px] font-bold">알레르기 없이{allergens.length ? ` (${allergens.length})` : ""}<span aria-hidden className="transition-transform group-open:rotate-180">⌄</span></summary>
          <div className="flex flex-wrap gap-2">{ALLERGENS.map((a) => <Chip key={a} selected={allergens.includes(a)} onClick={() => setAllergens(toggle(allergens, a))}>{allergenLabel[a]}</Chip>)}</div>
        </details>
        <label className="flex min-h-12 items-center justify-between gap-3">
          <span><span className="block font-bold">가진 재료 먼저 쓰기</span><span className="block text-[13px] text-muted">냉장고에 있는 재료로 만들 수 있는 걸 앞에 둬요.</span></span>
          <input type="checkbox" checked={usePantry} onChange={(e) => setUsePantry(e.target.checked)} className="h-6 w-6" />
        </label>
        <label className="flex min-h-12 items-center justify-between gap-3">
          <span><span className="block font-bold">이미 넣은 칸도 바꾸기</span><span className="block text-[13px] text-muted">끄면 빈칸만 채워요.</span></span>
          <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} className="h-6 w-6" />
        </label>
        <ActionError error={act.error} planReason="무료로는 하루치 식단만 제안해요. 구독하면 7일치를 한 번에 짜 줘요." />
        <PrimaryButton onClick={submit} disabled={act.busy}>{act.busy ? "짜는 중…" : `${days}일 식단 짜기`}</PrimaryButton>
      </div>
    </Sheet>
  );
}


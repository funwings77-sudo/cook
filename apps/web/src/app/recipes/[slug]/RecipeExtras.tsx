"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Ingredient, RecipeCollection, RecipeDetail } from "@sotdam/shared";
import { localizeAmount, nutritionSourceLabel, parseAmount, scaleGrams, toGrams, t } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/hooks";
import { dateTimeText } from "@/lib/format";
import { allergenLabel, cookingMethodLabel, courseLabel } from "@/lib/labels";
import { Sheet } from "@/components/Sheet";
import { SecondaryButton, inputCls } from "@/components/ui";
import { ErrorState, Skeleton } from "@/components/states";
import { ActionError, CostText, DietBadges, EstimateTag, useAction } from "@/components/v3ui";
import { CheckIcon } from "@/components/Icons";

// ───────── 분량 표시(가정 계량 ↔ g) ─────────
export type UnitMode = "HOUSEHOLD" | "METRIC";
const fmt = (n: number) => (Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10));

/** 인분과 단위에 맞춘 분량 글자. 바꿀 수 없으면 원래 표기를 그대로(배수는 ×로) 보여 준다. */
export function amountFor(ing: Ingredient, base: number, now: number, mode: UnitMode): string {
  return localizeAmount(rawAmountFor(ing, base, now, mode));
}

function rawAmountFor(ing: Ingredient, base: number, now: number, mode: UnitMode): string {
  const ratio = now / base;
  const parsed = ing.household ? parseAmount(ing.household) : null;
  if (mode === "METRIC") {
    if (ing.grams) return `${scaleGrams(ing.grams, base, now)}g`;
    if (parsed) {
      const g = toGrams(parsed.amount, parsed.unit);
      if (g !== null) return `${scaleGrams(g, 1, ratio)}g`;
    }
  }
  if (now === base) return ing.household;
  if (parsed && parsed.unit !== "g" && parsed.unit !== "kg") return `${fmt(parsed.amount * ratio)}${parsed.unit}`;
  if (parsed) return `${scaleGrams(parsed.amount, 1, ratio)}${parsed.unit}`;
  return ing.household ? `${ing.household} ×${fmt(ratio)}` : "";
}

/** 분량을 g으로 바꿀 수 있는가(토글을 보일지) */
export function canShowGrams(ings: Ingredient[]) {
  return ings.some((i) => i.grams || (i.household && (() => { const p = parseAmount(i.household); return !!p && toGrams(p.amount, p.unit) !== null; })()));
}

// ───────── 배지 줄 ─────────
export function RecipeBadges({ r }: { r: RecipeDetail }) {
  const n = r.perServing ?? r.nutrition;
  const estKcal = !r.officialKcal && n?.kcal ? Math.round(n.kcal) : null;
  const hasAny = r.diets?.length || r.allergens?.length || r.costPerServingKrw !== undefined || r.course || r.ownerOnly || r.officialKcal || estKcal || r.cookingMethod;
  if (!hasAny) return null;
  return (
    <div className="mt-3 space-y-2 text-[14px]">
      <div className="flex flex-wrap items-center gap-2">
        {r.ownerOnly && <span className="rounded-full bg-inverse px-3 py-0.5 text-[13px] font-bold text-inverse-fg">{t("나만 보기")}</span>}
        {r.course && <span className="rounded-full bg-stone px-3 py-0.5 text-[13px] font-semibold">{courseLabel[r.course]}</span>}
        {r.cookingMethod && r.cookingMethod !== "OTHER" && <span className="rounded-full bg-stone px-3 py-0.5 text-[13px] font-semibold">{cookingMethodLabel[r.cookingMethod]}</span>}
        {r.officialKcal
          ? <span className="inline-flex items-center gap-1 rounded-full bg-ok-soft px-3 py-0.5 text-[13px] font-bold text-white" title={t("식품의약품안전처가 밝힌 1인분 열량이에요")}>{t("공식 열량 {n} kcal", { n: Math.round(r.officialKcal) })} <span className="font-semibold opacity-70">· {t("식약처")}</span></span>
          : estKcal ? <span className="inline-flex items-center gap-1 text-muted">{t("1인분 약 {n} kcal", { n: estKcal })} <EstimateTag /></span> : null}
        <DietBadges diets={r.diets} max={6} />
        {r.costPerServingKrw !== undefined && <CostText krw={r.costPerServingKrw} className="text-muted" />}
      </div>
      {r.allergens && r.allergens.length > 0 && (
        <p className="text-muted"><b className="text-fg">{t("알레르기")}</b> · {t("{list} 이(가) 들어 있어요", { list: r.allergens.map((a) => allergenLabel[a]).join(", ") })}</p>
      )}
      {r.ownerOnly && r.sourceUrl && (
        <p><a href={r.sourceUrl} target="_blank" rel="noreferrer noopener" className="font-semibold underline">{t("원문 보기")} ↗</a> <span className="text-muted">· {t("가져온 레시피는 나만 볼 수 있어요")}</span></p>
      )}
    </div>
  );
}

// ───────── 1인분 영양 ─────────
export function NutritionCard({ r }: { r: RecipeDetail }) {
  const n = r.perServing ?? r.nutrition;
  if (!n) return null;
  const official = r.officialKcal ? Math.round(r.officialKcal) : null;
  const items: [string, string][] = [[official ? t("열량(공식)") : t("열량"), `${official ?? Math.round(n.kcal)}kcal`], [t("탄수화물"), `${fmt(n.carbs)}g`], [t("단백질"), `${fmt(n.protein)}g`], [t("지방"), `${fmt(n.fat)}g`], [t("나트륨"), `${Math.round(n.sodiumMg)}mg`]];
  return (
    <section aria-labelledby="nut-title" className="mt-6 rounded-[18px] glass p-4">
      <h2 id="nut-title" className="flex items-center gap-2 text-[16px] font-extrabold">{t("1인분 영양")} {(r.nutritionAuto || !r.perServing) && <EstimateTag />}</h2>
      <dl className="mt-2 grid grid-cols-5 gap-1 text-center">
        {items.map(([k, v]) => <div key={k}><dt className="text-[13px] text-muted">{k}</dt><dd className="text-[15px] font-extrabold">{v}</dd></div>)}
      </dl>
      <p className="mt-2 text-[13px] text-muted">
        {official ? `${t("열량은 식약처 공식 값이고, 나머지는 추정이에요.")} ` : ""}{r.nutritionAuto ? `${t("재료 무게로 자동 계산했어요.")} ` : ""}{t("실제와 다를 수 있어요.")}{r.nutrition?.source ? ` ${t("출처: {source}", { source: nutritionSourceLabel(r.nutrition.source) })}` : ""}
      </p>
    </section>
  );
}

// ───────── 우리 동네 재료로 바꾸기 ─────────
/** 한국 마트에서 구하기 어려운 재료가 있을 때만 보인다: 무엇으로 · 얼마나 · 맛이 어떻게 달라지는지. 로그인 없이 */
export function LocalSwaps({ recipeId }: { recipeId: number }) {
  const q = useAsync(() => api.recipes.swaps(recipeId), [recipeId]);
  if (!q.data?.length) return null;
  return (
    <details className="card mt-4 p-4">
      <summary className="flex min-h-12 cursor-pointer flex-wrap items-center gap-x-2 text-[17px] font-bold"><span aria-hidden>🧺</span>{t("우리 동네 재료로 바꾸기")} <span className="text-[14px] font-semibold text-muted">{t("{n}가지", { n: q.data.length })}</span></summary>
      <ul className="divide-y divide-line">
        {q.data.map((s) => (
          <li key={s.ingredient} className="py-3">
            <p className="text-[16px] font-bold">{s.ingredient}</p>
            {s.options.map((o) => (
              <div key={o.name} className="mt-2 rounded-[14px] bg-paper p-3">
                <p className="text-[16px] font-bold">→ {o.name}</p>
                <p className="text-[14px] text-muted">{o.ratio}</p>
                <p className="mt-1 text-[15px]">{o.taste}</p>
                {o.allergen && <p className="mt-1 text-[14px] font-bold">{t("알레르기 확인: {name}", { name: o.allergen })}</p>}
              </div>
            ))}
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[13px] text-muted">{t("어림한 비율이에요. 조금씩 넣고 맛을 보며 맞춰요.")}</p>
    </details>
  );
}

// ───────── 대체 재료(AI·규칙) ─────────
export function SubstituteSheet({ recipeId, ingredient, onClose }: { recipeId: number; ingredient: string | null; onClose: () => void }) {
  const q = useAsync(() => api.ai.substitute(recipeId, ingredient!), [recipeId, ingredient], !!ingredient);
  return (
    <Sheet open={!!ingredient} onClose={onClose} title={t("{name} 대신", { name: ingredient ?? "" })}>
      {q.loading ? <Skeleton className="h-40" /> : q.error ? <ErrorState compact error={q.error} onRetry={q.reload} />
        : !q.data?.options.length ? <p className="text-[15px] text-muted">{t("알맞은 대체 재료를 찾지 못했어요.")}</p> : (
          <>
            <ul className="divide-y divide-line rounded-[18px] glass">
              {q.data.options.map((o, i) => (
                <li key={i} className="px-4 py-3">
                  <p className="font-bold">{o.slug ? <Link href={`/ingredients/${encodeURIComponent(o.slug)}`} className="underline">{o.name}</Link> : o.name}
                    <span className="ml-2 text-[14px] font-semibold text-muted">{o.ratio}</span></p>
                  {o.note && <p className="text-[14px] text-muted">{o.note}</p>}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[13px] text-muted">{q.data.engine === "AI" ? t("AI가 제안했어요") : t("규칙으로 찾았어요")} · {t("맛과 식감이 조금 달라질 수 있어요.")}</p>
          </>
        )}
    </Sheet>
  );
}

// ───────── 레시피 박스에 담기 ─────────
export function CollectionsSheet({ open, onClose, recipeId, onToast }: { open: boolean; onClose: () => void; recipeId: number; onToast: (msg: string) => void }) {
  const boxes = useAsync(() => api.collections.list(), [recipeId, open], open);
  const containing = useAsync(() => api.collections.containing(recipeId), [recipeId, open], open);
  const [list, setList] = useState<RecipeCollection[] | null>(null);
  const [inIds, setInIds] = useState<number[]>([]);
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState("");
  const act = useAction();
  useEffect(() => { if (boxes.data) setList(boxes.data); }, [boxes.data]);
  useEffect(() => { if (containing.data) setInIds(containing.data); }, [containing.data]);

  async function toggle(b: RecipeCollection) {
    const has = inIds.includes(b.id);
    setInIds((x) => (has ? x.filter((y) => y !== b.id) : [...x, b.id]));
    const res = await act.run(() => (has ? api.collections.removeRecipe(b.id, recipeId) : api.collections.add(b.id, recipeId)));
    if (!res) { setInIds((x) => (has ? [...x, b.id] : x.filter((y) => y !== b.id))); return; }
    setList((xs) => (xs ?? []).map((x) => (x.id === res.id ? res : x)));
    onToast(has ? t("‘{name}’에서 뺐어요", { name: b.name }) : t("‘{name}’에 담았어요", { name: b.name }));
  }
  async function create(e: React.FormEvent) {
    e.preventDefault();
    const n = name.trim();
    if (!n) return;
    const box = await act.run(() => api.collections.create({ name: n, emoji: emoji.trim() || undefined }));
    if (!box) return;
    setName(""); setEmoji("");
    setList((xs) => [...(xs ?? []), box]);
    const added = await act.run(() => api.collections.add(box.id, recipeId));
    if (added) { setInIds((x) => [...x, box.id]); setList((xs) => (xs ?? []).map((x) => (x.id === added.id ? added : x))); onToast(t("‘{name}’을(를) 만들고 담았어요", { name: box.name })); }
  }

  return (
    <Sheet open={open} onClose={onClose} title={t("레시피 박스에 담기")}>
      {(boxes.loading || containing.loading) && !list ? <Skeleton className="h-40" />
        : boxes.error && !list ? <ErrorState compact error={boxes.error} onRetry={boxes.reload} /> : (
          <>
            {!list?.length ? <p className="text-[15px] text-muted">{t("아직 박스가 없어요. 아래에서 하나 만들어 봐요.")}</p> : (
              <ul className="divide-y divide-line rounded-[18px] glass">
                {list.map((b) => {
                  const on = inIds.includes(b.id);
                  return (
                    <li key={b.id}>
                      <button type="button" onClick={() => toggle(b)} aria-pressed={on} disabled={act.busy} className="flex min-h-14 w-full items-center gap-3 px-4 text-left disabled:opacity-60">
                        <span aria-hidden className="w-7 text-center text-xl">{b.emoji || "📦"}</span>
                        <span className="flex-1"><span className="block font-bold">{b.name}</span><span className="block text-[13px] text-muted">{t("{n}개", { n: b.count })}</span></span>
                        <span className={`flex h-7 w-7 items-center justify-center rounded-full ${on ? "bg-olive text-white" : "border-2 border-sd-stroke-contrast"}`}>{on && <CheckIcon size={15} strokeWidth={3} />}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            <form onSubmit={create} className="mt-4 flex gap-2">
              <label className="w-16"><span className="sr-only">{t("이모지")}</span><input className={`${inputCls} px-2 text-center`} value={emoji} maxLength={2} onChange={(e) => setEmoji(e.target.value)} placeholder="📦" /></label>
              <label className="flex-1"><span className="sr-only">{t("새 박스 이름")}</span><input className={inputCls} value={name} maxLength={30} onChange={(e) => setName(e.target.value)} placeholder={t("새 박스 이름 (예: 주말 브런치)")} /></label>
              <SecondaryButton type="submit" disabled={act.busy || !name.trim()} className="h-14">{t("만들기")}</SecondaryButton>
            </form>
            <ActionError className="mt-3" error={act.error} planReason={t("무료로는 레시피 박스를 3개까지 만들 수 있어요. 구독하면 마음껏 만들 수 있어요.")} />
            <Link href="/me/collections" className="mt-3 inline-flex min-h-12 items-center text-[15px] font-semibold underline">{t("내 레시피 박스 모두 보기")}</Link>
          </>
        )}
    </Sheet>
  );
}

// ───────── 내 메모 ─────────
export function NoteEditor({ recipeId }: { recipeId: number }) {
  const { user } = useAuth();
  const q = useAsync(() => api.notes.get(recipeId), [recipeId, user?.id], !!user);
  const [text, setText] = useState("");
  const [at, setAt] = useState<string | undefined>();
  const [status, setStatus] = useState<string | null>(null);
  const act = useAction();
  useEffect(() => { if (q.data) { setText(q.data.text ?? ""); setAt(q.data.updatedAt); } }, [q.data]);
  if (!user) return null;
  async function save() {
    setStatus(null);
    const n = await act.run(() => api.notes.save(recipeId, text));
    if (n) { setAt(n.updatedAt); setStatus(t("저장했어요")); }
  }
  return (
    <details className="group mt-8 rounded-[18px] glass" open={!!q.data?.text || undefined}>
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between px-5 font-bold">
        {t("내 메모")} <span className="text-[13px] font-normal text-muted">{t("나만 볼 수 있어요")}</span>
      </summary>
      <div className="px-5 pb-5">
        {q.loading ? <Skeleton className="h-24" /> : (
          <>
            <label className="block"><span className="sr-only">{t("메모")}</span>
              <textarea value={text} onChange={(e) => { setText(e.target.value); setStatus(null); }} maxLength={2000} rows={4}
                placeholder={t("예: 설탕은 반만 넣어도 충분했어요. 다음엔 불을 조금 약하게.")}
                className="w-full rounded-[14px] border border-line bg-stone p-4 text-[16px] outline-none focus:border-fg" />
            </label>
            <div className="mt-2 flex items-center justify-between gap-3">
              <span role="status" className="text-[13px] text-muted">{status ?? (at ? t("{date}에 저장", { date: dateTimeText(at) }) : "")}</span>
              <SecondaryButton onClick={save} disabled={act.busy}>{act.busy ? t("저장하는 중…") : t("메모 저장")}</SecondaryButton>
            </div>
            <ActionError className="mt-2" error={act.error} />
          </>
        )}
      </div>
    </details>
  );
}


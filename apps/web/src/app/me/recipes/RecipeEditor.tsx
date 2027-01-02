"use client";

import { useState } from "react";
import type { Category, Course, Ingredient, RecipeDraft } from "@sotdam/shared";
import { categoryLabel, t } from "@sotdam/shared";
import { COURSES, courseLabel } from "@/lib/labels";
import { Field, PrimaryButton, inputCls } from "@/components/ui";
import { ActionError } from "@/components/v3ui";
import { ChevronDown, ChevronUp, XIcon } from "@/components/Icons";

export const emptyDraft = (): RecipeDraft => ({ title: "", servings: 2, ingredients: [{ name: "", household: "" }], steps: [{ order: 1, text: "" }] });

type StepRow = RecipeDraft["steps"][number];

/** 가져온 내용의 근거 표시(이름이 그대로일 때만 — 고치면 사라진다). estimated: '추정'으로 강조 */
export type IngredientHint = { label: string; estimated: boolean; matched?: string };

/** 내 레시피 편집기: 가져온 초안을 고치거나 직접 쓴다. */
export function RecipeEditor({ initial, onSave, busy, error, saveLabel = t("저장하기"), ingredientHints, stepHints, leftover }: {
  initial: RecipeDraft; onSave: (d: RecipeDraft) => void; busy: boolean; error: unknown; saveLabel?: string;
  /** 재료 이름 → 근거(추출한 레시피) */
  ingredientHints?: Record<string, IngredientHint>;
  /** 단계 글 → 짧은 표시(예: '영상 1:23') */
  stepHints?: Record<string, string>;
  /** 글에서 어디에도 넣지 못한 줄: 버리지 않고 보여 주고, 누르면 재료 · 순서에 넣는다 */
  leftover?: string[];
}) {
  const [d, setD] = useState<RecipeDraft>(initial);
  const [rest, setRest] = useState<string[]>(leftover ?? []);
  const set = <K extends keyof RecipeDraft>(k: K, v: RecipeDraft[K]) => setD((x) => ({ ...x, [k]: v }));
  const setIng = (i: number, patch: Partial<Ingredient>) => set("ingredients", d.ingredients.map((x, n) => (n === i ? { ...x, ...patch } : x)));
  const setStep = (i: number, patch: Partial<StepRow>) => set("steps", d.steps.map((x, n) => (n === i ? { ...x, ...patch } : x)));
  const renumber = (steps: StepRow[]) => steps.map((s, i) => ({ ...s, order: i + 1 }));
  function move(i: number, dir: -1 | 1) {
    const j = i + dir;
    if (j < 0 || j >= d.steps.length) return;
    const xs = d.steps.slice();
    [xs[i], xs[j]] = [xs[j], xs[i]];
    set("steps", renumber(xs));
  }
  const num = (v: string) => (v === "" ? undefined : Math.max(0, Number(v)) || undefined);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    onSave({
      ...d,
      title: d.title.trim(),
      ingredients: d.ingredients.filter((i) => i.name.trim()).map((i) => ({ ...i, name: i.name.trim(), household: (i.household ?? "").trim() })),
      steps: renumber(d.steps.filter((s) => s.text.trim()).map((s) => ({ ...s, text: s.text.trim() }))),
    });
  }

  const small = `${inputCls} h-12`;
  return (
    <form onSubmit={submit} className="space-y-5">
      <Field label={t("이름")}><input className={inputCls} required maxLength={80} value={d.title} onChange={(e) => set("title", e.target.value)} placeholder={t("예: 엄마표 된장찌개")} /></Field>
      <Field label={t("한 줄 소개(선택)")}><input className={inputCls} maxLength={200} value={d.summary ?? ""} onChange={(e) => set("summary", e.target.value)} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("인분")}><input className={inputCls} inputMode="numeric" value={d.servings ?? ""} onChange={(e) => set("servings", num(e.target.value))} /></Field>
        <Field label={t("시간(분)")}><input className={inputCls} inputMode="numeric" value={d.minutes ?? ""} onChange={(e) => set("minutes", num(e.target.value))} /></Field>
        <Field label={t("종류")}>
          <select className={inputCls} value={d.category ?? ""} onChange={(e) => set("category", (e.target.value || undefined) as Category | undefined)}>
            <option value="">{t("고르기")}</option>
            {(Object.keys(categoryLabel) as Category[]).map((c) => <option key={c} value={c}>{categoryLabel[c]}</option>)}
          </select>
        </Field>
        <Field label={t("식단 역할")}>
          <select className={inputCls} value={d.course ?? ""} onChange={(e) => set("course", (e.target.value || undefined) as Course | undefined)}>
            <option value="">{t("고르기")}</option>
            {COURSES.map((c) => <option key={c} value={c}>{courseLabel[c]}</option>)}
          </select>
        </Field>
      </div>

      <fieldset>
        <legend className="mb-2 text-[15px] font-bold">{t("재료")}</legend>
        <ul className="space-y-2">
          {d.ingredients.map((ing, i) => (
            <li key={i} className="flex flex-wrap gap-2">
              <label className="min-w-0 flex-[2]"><span className="sr-only">{t("재료 {n} 이름", { n: i + 1 })}</span><input className={small} value={ing.name} onChange={(e) => setIng(i, { name: e.target.value })} placeholder={t("두부")} /></label>
              <label className="min-w-0 flex-1"><span className="sr-only">{t("재료 {n} 양", { n: i + 1 })}</span><input className={small} value={ing.household ?? ""} onChange={(e) => setIng(i, { household: e.target.value })} placeholder={t("1모")} /></label>
              <label className="w-20"><span className="sr-only">{t("재료 {n} 그램", { n: i + 1 })}</span><input className={small} inputMode="decimal" value={ing.grams ?? ""} onChange={(e) => setIng(i, { grams: num(e.target.value) })} placeholder="g" /></label>
              <button type="button" aria-label={t("재료 {n} 빼기", { n: i + 1 })} onClick={() => set("ingredients", d.ingredients.filter((_, n) => n !== i))} className="flex h-12 w-12 shrink-0 items-center justify-center text-muted"><XIcon size={18} /></button>
              {ingredientHints?.[ing.name] && (
                <p className="basis-full pl-1 text-[13px] leading-5">
                  <span className={`mr-1 inline-flex rounded-[14px] px-2 font-bold ${ingredientHints[ing.name].estimated ? "bg-sd-brand-weak text-[#80590a]" : "bg-stone text-muted"}`}>{ingredientHints[ing.name].label}</span>
                  {ingredientHints[ing.name].estimated && <span className="text-muted">{t("분량을 확인해 주세요")}</span>}
                  {ingredientHints[ing.name].matched && <span className="ml-1 text-muted">· {t("솥담 재료: {name}", { name: ingredientHints[ing.name].matched! })}</span>}
                </p>
              )}
            </li>
          ))}
        </ul>
        <button type="button" onClick={() => set("ingredients", [...d.ingredients, { name: "", household: "" }])} className="mt-2 min-h-12 text-[15px] font-bold">+ {t("재료 더하기")}</button>
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-[15px] font-bold">{t("만드는 순서")}</legend>
        <ol className="space-y-2">
          {d.steps.map((s, i) => (
            <li key={i} className="rounded-[18px] border border-line p-3">
              <div className="flex gap-2">
                <span className="flex h-12 w-8 shrink-0 items-center justify-center font-extrabold">{i + 1}</span>
                <label className="flex-1"><span className="sr-only">{t("{n}단계", { n: i + 1 })}</span>
                  <textarea rows={2} value={s.text} onChange={(e) => setStep(i, { text: e.target.value })} className="w-full rounded-[16px] border border-line bg-white p-3 text-[16px] outline-none focus:border-sage" /></label>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-1 pl-10">
                <label className="flex items-center gap-1 text-[14px] text-muted">{t("타이머(분)")}
                  <input className="h-12 w-16 rounded-[14px] border border-line bg-stone px-2 text-[15px] text-fg" inputMode="numeric"
                    value={s.timerSeconds ? Math.round(s.timerSeconds / 60) : ""} onChange={(e) => setStep(i, { timerSeconds: e.target.value ? Number(e.target.value) * 60 || undefined : undefined })} /></label>
                {stepHints?.[s.text] && <span className="rounded-[9px] bg-stone px-2 text-[13px] font-bold leading-6 text-muted">{stepHints[s.text]}</span>}
                <span className="flex-1" />
                <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label={t("{n}단계 위로", { n: i + 1 })} className="flex h-12 w-12 items-center justify-center disabled:opacity-30"><ChevronUp size={18} /></button>
                <button type="button" onClick={() => move(i, 1)} disabled={i === d.steps.length - 1} aria-label={t("{n}단계 아래로", { n: i + 1 })} className="flex h-12 w-12 items-center justify-center disabled:opacity-30"><ChevronDown size={18} /></button>
                <button type="button" onClick={() => set("steps", renumber(d.steps.filter((_, n) => n !== i)))} aria-label={t("{n}단계 빼기", { n: i + 1 })} className="flex h-12 w-12 items-center justify-center text-muted"><XIcon size={18} /></button>
              </div>
            </li>
          ))}
        </ol>
        <button type="button" onClick={() => set("steps", [...d.steps, { order: d.steps.length + 1, text: "" }])} className="mt-2 min-h-12 text-[15px] font-bold">+ {t("단계 더하기")}</button>
      </fieldset>

      {rest.length > 0 && (
        <section className="rounded-[18px] bg-stone p-4" aria-labelledby="leftover-title">
          <h2 id="leftover-title" className="text-[15px] font-bold">{t("넣지 않은 줄 {n}개", { n: rest.length })}</h2>
          <p className="mt-1 text-[13px] text-muted">{t("재료인지 순서인지 알 수 없어 따로 뒀어요. 필요한 줄만 넣어 주세요. 그대로 두면 저장되지 않아요.")}</p>
          <ul className="mt-3 space-y-2">
            {rest.map((line, i) => {
              const drop = () => setRest((xs) => xs.filter((_, n) => n !== i));
              return (
                <li key={`${i}-${line}`} className="rounded-[14px] bg-stone px-3 py-2">
                  <p className="break-words text-[15px]">{line}</p>
                  <div className="mt-1 flex flex-wrap gap-2">
                    <button type="button" className="border border-line bg-white min-h-12 rounded-[15px] px-4 text-[14px] font-bold" onClick={() => { set("ingredients", [...d.ingredients, { name: line.slice(0, 80), household: "" }]); drop(); }}>{t("재료에 넣기")}</button>
                    <button type="button" className="border border-line bg-white min-h-12 rounded-[15px] px-4 text-[14px] font-bold" onClick={() => { set("steps", renumber([...d.steps, { order: 0, text: line }])); drop(); }}>{t("순서에 넣기")}</button>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {d.sourceUrl && <p className="text-[14px]">{t("원문:")} <a href={d.sourceUrl} target="_blank" rel="noreferrer noopener" className="font-semibold underline break-all">{d.sourceUrl}</a></p>}
      <p className="rounded-[14px] bg-stone px-4 py-3 text-[14px]">{t("가져온 레시피는")} <b>{t("나만 볼 수 있어요")}</b>. {t("공개하거나 판매할 수 없어요.")}</p>
      <ActionError error={error} />
      <PrimaryButton type="submit" disabled={busy || !d.title.trim()}>{busy ? t("저장하는 중…") : saveLabel}</PrimaryButton>
    </form>
  );
}

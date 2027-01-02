"use client";

import Link from "next/link";
import { useState } from "react";
import type { ExtractEvidence, ExtractHeat, ExtractNutrition, ExtractResult, ExtractSource } from "@sotdam/shared";
import { t, tk } from "@sotdam/shared";
import { Chip, PrimaryButton, SecondaryButton, inputCls } from "@/components/ui";
import { ResultCard } from "@/components/Cards";
import { Details } from "@/components/v3ui";
import { clock } from "@/lib/extractMedia";
import { allergenLabel } from "@/lib/labels";
import type { IngredientHint } from "../RecipeEditor";

const EVIDENCE_LABEL: Record<ExtractEvidence, string> = {
  SPOKEN: tk("말로 들음"), TEXT: tk("글에 적힘"), DESCRIPTION: tk("설명란"), SEEN: tk("화면에 보임"), ESTIMATED: tk("추정"),
};
const SEEN_BY_SOURCE: Record<ExtractSource, string> = { PHOTO: tk("사진에 보임"), VIDEO: tk("화면에 보임"), LINK: tk("대표 장면에 보임") };
const TEXT_BY_SOURCE: Record<ExtractSource, string> = { PHOTO: tk("글에 적힘"), VIDEO: tk("자막·글"), LINK: tk("레시피 페이지") };

/** 서버가 보내는 진행 상황 · 안내 문장(화면에서 t()로 번역 — 여기 적어 두어야 번역 열쇠로 모인다) */
export const SERVER_TEXTS = [
  tk("솥담에 없는 요리라 재료와 조리법을 더 꼼꼼히 정리하는 중"),
  tk("솥담에 없는 요리라 재료 손질 · 분량 · 불 세기 · 조리 방식을 한 번 더 꼼꼼히 정리했어요"),
  tk("솥담에 없는 요리예요. 정밀 정리는 하지 못해 처음 읽은 내용을 보여 줘요"),
  tk("'말로 들음'·'자막·글' 표시가 붙은 분량은 영상에 나온 그대로예요"),
  tk("AI가 읽은 내용이라 틀릴 수 있어요. 저장 전에 확인해 주세요"),
  tk("개인용으로만 저장돼요(공개·판매 불가)"),
  tk("다 읽었어요"),
  tk("보이는 재료로 레시피를 짜는 중"),
  tk("사진 속 재료로 만들 수 있는 요리를 제안했어요"),
  tk("사진 종류와 재료를 살펴보는 중"),
  tk("사진에 보이지 않는 재료는 이 요리에 보통 쓰는 것으로 추정했어요"),
  tk("사진에 일부만 보여요. 빠진 내용이 있을 수 있어요"),
  tk("사진을 살펴보는 중"),
  tk("사진이 어두워서 잘못 읽은 곳이 있을 수 있어요"),
  tk("사진이 흐려서 잘못 읽은 곳이 있을 수 있어요"),
  tk("살펴본 내용으로 다시 만드는 중"),
  tk("설명란과 대표 장면으로 레시피를 정리하는 중"),
  tk("설명란에 연결된 레시피 페이지의 재료와 분량을 함께 읽었어요"),
  tk("설명란을 읽지 못해 제목과 대표 장면만으로 추정했어요"),
  tk("설명란의 레시피 링크를 읽는 중"),
  tk("소리가 없는 영상이라 분량은 화면으로 추정한 값이에요"),
  tk("솥담에 같은 요리가 있는지 찾는 중"),
  tk("영상 길이와 소리를 확인하는 중"),
  tk("영상 속 말을 받아 적는 중"),
  tk("영상 속 말을 받아 적지 못해 장면만으로 읽었어요. 분량은 화면으로 추정한 값이에요"),
  tk("영상 정보를 읽는 중"),
  tk("영상 정보에 없는 재료가 많아 추정했어요. 영상 파일을 직접 올리면 장면과 말을 함께 읽어 더 정확해요"),
  tk("영상 제목과 설명란을 읽는 중"),
  tk("영상은 내려받지 않고 공개된 제목 · 설명란 · 대표 이미지만 읽었어요. 원본 링크를 함께 저장해요"),
  tk("영상을 받았어요"),
  tk("올린 영상은 읽은 뒤 바로 지웠어요"),
  tk("완성된 요리 모습으로 거꾸로 짠 레시피예요. 분량과 양념은 실제와 다를 수 있어요"),
  tk("원문에 없는 재료는 꼭 필요한 것만 보충했어요"),
  tk("장면과 말을 맞춰 레시피로 정리하는 중"),
  tk("장면이 바뀌는 곳을 고르는 중"),
  tk("적힌 레시피를 옮겨 적는 중"),
] as const;

export const HEAT_LABEL: Record<ExtractHeat, string> = {
  LOW: tk("약불"), MEDIUM_LOW: tk("중약불"), MEDIUM: tk("중불"), MEDIUM_HIGH: tk("중강불"), HIGH: tk("센불"),
};

export function evidenceLabel(e: ExtractEvidence, source: ExtractSource): string {
  if (e === "SEEN") return t(SEEN_BY_SOURCE[source]);
  if (e === "TEXT") return t(TEXT_BY_SOURCE[source]);
  return t(EVIDENCE_LABEL[e]);
}

/** 편집기에 넘길 근거 표시(재료 이름 · 단계 글 기준) */
export function hintsOf(r: ExtractResult): { ingredients: Record<string, IngredientHint>; steps: Record<string, string> } {
  const ingredients: Record<string, IngredientHint> = {};
  r.draft.ingredients.forEach((ing, i) => {
    const m = r.ingredientMeta[i];
    if (!m) return;
    const at = m.atSecond !== undefined && m.atSecond !== null ? ` ${clock(m.atSecond)}` : "";
    ingredients[ing.name] = { label: evidenceLabel(m.evidence, r.source) + at, estimated: m.evidence === "ESTIMATED", matched: m.matchedName && m.matchedName !== ing.name ? m.matchedName : undefined };
  });
  const steps: Record<string, string> = {};
  r.draft.steps.forEach((s, i) => {
    const m = r.stepMeta[i];
    if (!m) return;
    const parts: string[] = [];
    if (m.startSecond !== undefined && m.startSecond !== null) parts.push(t("영상 {time}", { time: clock(m.startSecond) }));
    if (m.heat) parts.push(t(HEAT_LABEL[m.heat]));
    if (m.cue) parts.push(t("기준: {cue}", { cue: m.cue }));
    if (!parts.length && m.evidence === "ESTIMATED") parts.push(t("추정"));
    if (parts.length) steps[s.text] = parts.join(", ");
  });
  return { ingredients, steps };
}

function confidenceText(c: number) {
  if (c >= 75) return { label: t("정확도 높음"), cls: "bg-tile-sage" };
  if (c >= 50) return { label: t("정확도 보통"), cls: "bg-tile-butter" };
  return { label: t("정확도 낮음, 꼭 확인"), cls: "bg-tile-butter" };
}

/**
 * 읽은 결과 확인: 정확도 · 요리 이름 후보(사진은 골라 다시 만들기) · 추정한 재료 하나씩 확인 · AI가 본 것 · 같은 요리 · 경고.
 * onConfirm 에 확인을 마친 결과(뺀 재료 반영)를 넘기면 편집 화면으로 간다.
 */
export function ExtractReview({ result, onConfirm, onRetry, retrying }: {
  result: ExtractResult;
  onConfirm: (r: ExtractResult) => void;
  onRetry?: (dishHint: string) => void;
  retrying?: boolean;
}) {
  const [removed, setRemoved] = useState<Set<number>>(new Set());
  const [kept, setKept] = useState<Set<number>>(new Set());
  const [hint, setHint] = useState("");
  const c = confidenceText(result.confidence);
  const estimated = result.draft.ingredients.map((ing, i) => ({ ing, i, m: result.ingredientMeta[i] })).filter((x) => x.m?.evidence === "ESTIMATED");
  const pending = estimated.filter((x) => !removed.has(x.i) && !kept.has(x.i)).length;
  const counts = result.ingredientMeta.reduce<Record<string, number>>((a, m) => { a[m.evidence] = (a[m.evidence] ?? 0) + 1; return a; }, {});

  function confirm() {
    const keep = (i: number) => !removed.has(i);
    onConfirm({
      ...result,
      draft: { ...result.draft, ingredients: result.draft.ingredients.filter((_, i) => keep(i)) },
      ingredientMeta: result.ingredientMeta.filter((_, i) => keep(i)),
    });
  }

  return (
    <div className="space-y-4">
      <ResultCard emoji="📥" title={result.draft.title || t("읽어 왔어요")}
        summary={<span className="inline-flex flex-wrap items-center gap-2">
          <span className={`rounded-[14px] px-2 text-[13px] font-bold leading-6 text-fg ${c.cls}`}>{c.label} {result.confidence}%</span>
          {result.video && <span className="text-[13px]">{t("영상 {time}, 장면 {n}장", { time: clock(result.video.durationSeconds), n: result.video.frames })}{result.video.transcribed ? `, ${t("말 받아 적음")}` : ""}</span>}
          {result.link && <span className="text-[13px]">{result.link.description ? t("설명란을 읽었어요") : t("제목과 대표 장면만 읽었어요")}</span>}
        </span>}>
        <p className="text-[14px] text-muted">
          {t("재료 {n}개, 순서 {m}단계", { n: result.draft.ingredients.length, m: result.draft.steps.length })}
          {(Object.keys(counts) as ExtractEvidence[]).map((e) => `, ${evidenceLabel(e, result.source)} ${counts[e]}`).join("")}
        </p>

        {result.candidates.length > 0 && (
          <div className="mt-4">
            <p className="text-[15px] font-bold">{result.canRetryWithHint ? t("다른 요리인가요? 고르면 다시 만들어요") : t("AI가 생각한 요리")}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {result.candidates.map((cd) => (
                <Chip key={cd.name} selected={cd.name === result.draft.title} onClick={result.canRetryWithHint && onRetry && cd.name !== result.draft.title ? () => onRetry(cd.name) : undefined}>
                  {cd.name} <span className="ml-1 text-[13px] opacity-70">{cd.confidence}%</span>
                </Chip>
              ))}
            </div>
            {result.canRetryWithHint && onRetry && (
              <div className="mt-2 flex gap-2">
                <input className={`${inputCls} h-12 flex-1`} value={hint} maxLength={60} onChange={(e) => setHint(e.target.value)} placeholder={t("요리 이름 직접 적기")} />
                <SecondaryButton onClick={() => onRetry(hint.trim())} disabled={retrying || hint.trim().length < 2}>{retrying ? t("만드는 중…") : t("다시 만들기")}</SecondaryButton>
              </div>
            )}
            {result.canRetryWithHint && <p className="mt-1 text-[13px] text-muted">{t("같은 사진으로 1시간 안에 다시 만들면 사용 횟수를 세지 않아요.")}</p>}
          </div>
        )}
      </ResultCard>

      {estimated.length > 0 && (
        <section className="card p-[18px]" aria-labelledby="estimated-title">
          <h2 id="estimated-title" className="text-[16px] font-bold">{t("추정한 재료 {n}개 확인", { n: estimated.length })}</h2>
          <p className="mt-1 text-[13px] text-muted">{result.source === "PHOTO" ? t("사진에 보이지 않아 이 요리에 보통 쓰는 것으로 넣었어요. 맞는지 골라 주세요.") : t("영상 정보에 없어 보통 쓰는 것으로 넣었어요. 맞는지 골라 주세요.")}</p>
          <ul className="mt-3 space-y-2">
            {estimated.map(({ ing, i }) => (
              <li key={i} className={`flex items-center gap-2 rounded-[14px] bg-stone px-3 py-2 ${removed.has(i) ? "opacity-50" : ""}`}>
                <span className="min-w-0 flex-1 text-[15px]"><b className={removed.has(i) ? "line-through" : ""}>{ing.name}</b> <span className="text-muted">{ing.household}</span></span>
                <button type="button" aria-pressed={kept.has(i)} onClick={() => { setKept((s) => new Set(s).add(i)); setRemoved((s) => { const n = new Set(s); n.delete(i); return n; }); }}
                  className={`min-h-10 rounded-[14px] px-3 text-[14px] font-bold ${kept.has(i) ? "border border-sage bg-sage text-on-sage" : "border border-line bg-white"}`}>{t("넣기")}</button>
                <button type="button" aria-pressed={removed.has(i)} onClick={() => { setRemoved((s) => new Set(s).add(i)); setKept((s) => { const n = new Set(s); n.delete(i); return n; }); }}
                  className={`min-h-10 rounded-[14px] px-3 text-[14px] font-bold ${removed.has(i) ? "border border-sage bg-sage text-on-sage" : "border border-line bg-white"}`}>{t("빼기")}</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {result.nutrition && <NutritionCard n={result.nutrition} servings={result.draft.servings} />}

      {result.novel && (
        <section className="card p-[18px]" aria-labelledby="novel-title">
          <h2 id="novel-title" className="text-[16px] font-bold">{t("솥담에 없는 요리예요")}</h2>
          <p className="mt-1 text-[13px] text-muted">{result.method ? t("비교할 레시피가 없어, 근거를 한 번 더 대조해 재료 손질·분량·불 세기·조리 방식을 꼼꼼히 정리했어요.") : t("정밀 정리는 하지 못했어요. 처음 읽은 내용을 꼭 확인해 주세요.")}</p>
          {result.method && (
            <dl className="mt-3 space-y-3 text-[15px]">
              <div><dt className="text-[13px] font-bold text-muted">{t("조리 방식")}</dt><dd className="font-semibold">{result.method.style}</dd></div>
              {result.method.heatProfile && <div><dt className="text-[13px] font-bold text-muted">{t("불 조절")}</dt><dd>{result.method.heatProfile}</dd></div>}
              {result.method.techniques.length > 0 && (
                <div><dt className="text-[13px] font-bold text-muted">{t("핵심 기법")}</dt>
                  <dd className="mt-1 flex flex-wrap gap-1">{result.method.techniques.map((x) => <span key={x} className="rounded-[14px] bg-tile-sage px-2 text-[13px] font-semibold leading-6">{x}</span>)}</dd></div>
              )}
              {result.method.keyPoints.length > 0 && (
                <div><dt className="text-[13px] font-bold text-muted">{t("맛을 좌우하는 점")}</dt>
                  <dd><ul className="list-disc space-y-0.5 pl-5">{result.method.keyPoints.map((x) => <li key={x}>{x}</li>)}</ul></dd></div>
              )}
              {result.method.equipment.length > 0 && <div><dt className="text-[13px] font-bold text-muted">{t("도구")}</dt><dd>{result.method.equipment.join(", ")}</dd></div>}
            </dl>
          )}
          {result.method && (
            <Details summary={t("재료 손질과 단계별 불 세기 보기")} className="mt-3">
              <ul className="space-y-1 text-[14px]">
                {result.draft.ingredients.map((ing, i) => (
                  <li key={i}><b>{ing.name}</b> {ing.household}{ing.grams ? ` (${Math.round(ing.grams)}g)` : ""}{ing.note ? <span className="text-muted"> — {ing.note}</span> : null}</li>
                ))}
              </ul>
              <ol className="mt-3 list-decimal space-y-1 pl-5 text-[14px]">
                {result.draft.steps.map((st, i) => {
                  const m = result.stepMeta[i];
                  return (
                    <li key={i}>{st.text}
                      {(m?.heat || m?.cue) && <span className="block text-[13px] text-muted">{[m?.heat ? t(HEAT_LABEL[m.heat]) : "", m?.cue ? t("기준: {cue}", { cue: m.cue }) : ""].filter(Boolean).join(", ")}</span>}
                    </li>
                  );
                })}
              </ol>
            </Details>
          )}
        </section>
      )}

      {result.observations.length > 0 && (
        <Details summary={t("AI가 사진에서 본 것")}>
          <ul className="list-disc space-y-1 pl-5 text-[14px]">{result.observations.map((o, i) => <li key={i}>{o}</li>)}</ul>
        </Details>
      )}

      {!result.novel && result.similar.length > 0 && (
        <section className="card p-[18px]">
          <h2 className="text-[16px] font-bold">{t("솥담에 같은 요리 레시피가 있어요")}</h2>
          <ul className="mt-2 space-y-1">
            {result.similar.map((s) => <li key={s.id}><Link href={`/recipes/${s.slug}`} className="text-[15px] font-semibold underline">{s.title}</Link></li>)}
          </ul>
        </section>
      )}

      {result.tips.length > 0 && (
        <Details summary={t("따라 할 때 요령")}>
          <ul className="list-disc space-y-1 pl-5 text-[14px]">{result.tips.map((x, i) => <li key={i}>{x}</li>)}</ul>
        </Details>
      )}

      <ul className="list-disc space-y-1 pl-5 text-[13px] text-muted">{result.warnings.map((w, i) => <li key={i}>{t(w)}</li>)}</ul>

      <PrimaryButton onClick={confirm} disabled={retrying}>
        {pending > 0 ? t("확인 안 한 {n}개는 넣고 고치러 가기", { n: pending }) : t("확인했어요, 고치러 가기")}
      </PrimaryButton>
    </div>
  );
}

/** 영양 추정: 재료 사전 × 추정 분량. 1인분(인분을 모르면 전체) · 계산에 들어간 재료 비율 · 빠진 재료 · 알레르기 */
function NutritionCard({ n, servings }: { n: ExtractNutrition; servings?: number }) {
  const v = n.perServing ?? n.total;
  const rows: [string, string][] = [
    [t("열량"), `${Math.round(v.kcal)}kcal`], [t("탄수화물"), `${v.carbs}g`], [t("단백질"), `${v.protein}g`], [t("지방"), `${v.fat}g`], [t("나트륨"), `${Math.round(v.sodiumMg)}mg`],
  ];
  return (
    <section className="card p-[18px]" aria-labelledby="nutrition-title">
      <h2 id="nutrition-title" className="text-[16px] font-bold">
        {n.perServing && servings ? t("영양 추정, 1인분 ({n}인분 기준)", { n: servings }) : t("영양 추정, 전체")}
      </h2>
      <dl className="mt-3 grid grid-cols-5 gap-2 text-center">
        {rows.map(([k, val]) => (
          <div key={k} className="rounded-[12px] bg-stone px-1 py-2">
            <dt className="text-[13px] text-muted">{k}</dt>
            <dd className="text-[15px] font-bold">{val}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-[13px] text-muted">
        {t("솥담 재료 사전과 추정 분량으로 계산했어요(재료 {pct}% 반영). 재료나 분량을 고치면 달라져요.", { pct: n.coverage })}
      </p>
      {n.unmatched.length > 0 && <p className="mt-1 text-[13px] text-muted">{t("사전에 없어 빠진 재료: {list}", { list: n.unmatched.join(", ") })}</p>}
      {n.allergens.length > 0 && (
        <p className="mt-1 text-[13px] font-semibold text-tomato">
          {t("알레르기: {list}", { list: n.allergens.map((a) => allergenLabel[a] ?? a).join(", ") })}
          {n.unmatched.length > 0 ? ` ${t("(빠진 재료는 확인하지 못했어요)")}` : ""}
        </p>
      )}
    </section>
  );
}

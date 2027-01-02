"use client";

import { useState } from "react";
import { t, type ScrambleCheck } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { PrimaryButton, Screen } from "@/components/ui";
import { EmptyState, ErrorState, Skeleton } from "@/components/states";
import { ActionError, PageHead, useAction } from "@/components/v3ui";
import { CheckIcon, Ic } from "@/components/Icons";

/** 뒤죽박죽 조리법: 단계를 차례대로 누른다. 끌어 옮기지 않아도 되고, 판정은 서버가 한다 */
export function ScrambleClient() {
  const q = useAsync(async () => (await api.puzzles.scramble()) ?? null, [], true);
  const [order, setOrder] = useState<number[]>([]);
  const [res, setRes] = useState<ScrambleCheck | null>(null);
  const act = useAction();
  const s = q.data;
  const tap = (i: number) => { if (res?.done) return; setRes(null); setOrder((o) => (o.includes(i) ? o.filter((x) => x !== i) : [...o, i])); };
  async function check() { if (s) { const r = await act.run(() => api.puzzles.checkScramble(s.id, order)); if (r) setRes(r); } }
  return (
    <Screen>
      <PageHead title={t("뒤죽박죽 조리법")} strong={t("먼저 하는 일부터 눌러요")} sub={s ? s.title : undefined} />
      <div className="mt-5">
        {q.error && !s ? <ErrorState error={q.error} onRetry={q.reload} /> : s === undefined ? <Skeleton className="h-80 rounded-[24px]" />
          : !s ? <EmptyState emoji="🔀" title={t("오늘 문제를 준비하고 있어요")} body={t("내일 다시 들러 주세요.")} /> : (
            <>
              <ol className="space-y-2">
                {s.steps.map((x, i) => {
                  const at = order.indexOf(i), ok = res && at >= 0 ? res.right[at] : null;
                  return (
                    <li key={i}>
                      <button type="button" onClick={() => tap(i)} aria-pressed={at >= 0} className={`flex min-h-16 w-full items-start gap-3 rounded-[20px] border px-4 py-3.5 text-left text-[16px] leading-6 ${ok === false ? "border-sd-stroke-critical bg-white" : at >= 0 ? "border-sd-stroke-brand bg-sd-brand-weak" : "border-line bg-white"}`}>
                        <span aria-hidden className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-[9px] text-[14px] font-semibold ${at >= 0 ? "bg-sage" : "bg-stone"}`}>{at >= 0 ? at + 1 : ""}</span>
                        <span className="flex-1">{x}</span>
                        {ok !== null && <span aria-label={ok ? t("맞아요") : t("다른 자리예요")}>{ok ? <CheckIcon size={17} /> : <Ic name="refresh" size={17} exact />}</span>}
                      </button>
                    </li>
                  );
                })}
              </ol>
              <p role="status" className="mt-3 min-h-6 text-center text-[16px] font-bold">{res ? (res.done ? t("순서를 모두 맞혔어요!") : t("{n}개가 제자리예요. 나머지를 다시 눌러 바꿔요.", { n: res.right.filter(Boolean).length })) : ""}</p>
              <ActionError error={act.error} className="mt-2" />
              {res?.done && res.recipe ? <PrimaryButton href={`/recipes/${res.recipe.slug}`} large className="mt-2 w-full">{t("이 요리 만들기")}</PrimaryButton>
                : <PrimaryButton onClick={check} disabled={order.length !== s.steps.length || act.busy} large className="mt-2 w-full">{t("순서 확인하기")}</PrimaryButton>}
              {order.length > 0 && !res?.done && <button type="button" onClick={() => { setOrder([]); setRes(null); }} className="mt-2 min-h-12 w-full text-[16px] font-bold underline">{t("처음부터")}</button>}
            </>
          )}
      </div>
    </Screen>
  );
}

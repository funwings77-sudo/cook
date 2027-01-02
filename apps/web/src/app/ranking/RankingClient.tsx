"use client";

import { useState } from "react";
import type { Category, RankingEntry } from "@sotdam/shared";
import { categoryLabel, t } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { Chip, Screen } from "@/components/ui";
import { EmptyState, ErrorState, Skeleton } from "@/components/states";
import { RankingList } from "@/components/RankingList";
import { PageHead } from "@/components/v3ui";

export function RankingClient({ initial }: { initial?: RankingEntry[] }) {
  const [period, setPeriod] = useState<"WEEK" | "MONTH">("WEEK");
  const [cat, setCat] = useState<Category | null>(null);
  const q = useAsync(() => api.recipes.ranking({ period, category: cat ?? undefined, size: 30 }), [period, cat], true, undefined, initial);
  return (
    <Screen className="max-w-3xl">
      <PageHead title={t("인기 순위")} soft={t("많이 만들고 아끼는")} strong={t("인기 레시피")} sub={t("많이 보고, 저장하고, 끝까지 만든 레시피예요. ▲▼는 지난번보다 오르내린 순위예요.")} />
      <div className="segment mt-[22px]" role="group" aria-label={t("기간")}>
        <button type="button" aria-pressed={period === "WEEK"} onClick={() => setPeriod("WEEK")}>{t("이번 주")}</button>
        <button type="button" aria-pressed={period === "MONTH"} onClick={() => setPeriod("MONTH")}>{t("이번 달")}</button>
      </div>
      <div className="mt-3 flex flex-wrap gap-x-2" role="group" aria-label={t("종류")}>
        <Chip selected={cat === null} onClick={() => setCat(null)}>{t("모두")}</Chip>
        {(Object.keys(categoryLabel) as Category[]).map((c) => <Chip key={c} selected={cat === c} onClick={() => setCat(c)}>{categoryLabel[c]}</Chip>)}
      </div>
      <div className="mt-4">
        {q.loading ? <Skeleton className="h-96" /> : q.error ? <ErrorState error={q.error} onRetry={q.reload} />
          : !q.data?.length ? <EmptyState emoji="🏆" title={t("아직 순위가 없어요")} body={t("레시피를 만든 사람이 늘면 순위가 생겨요.")} />
          : <RankingList items={q.data} />}
      </div>
    </Screen>
  );
}

"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import type { GuideType } from "@sotdam/shared";
import { t } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAsync, useDebounced } from "@/lib/hooks";
import { GUIDE_TYPES, guideTypeLabel } from "@/lib/labels";
import { Chip, Screen } from "@/components/ui";
import { EmptyState, ErrorState, Skeleton } from "@/components/states";
import { GuideRow } from "./GuideRow";
import { PageHead } from "@/components/v3ui";
import { SearchIcon } from "@/components/Icons";

export function GuidesClient() {
  const sp = useSearchParams();
  const [type, setType] = useState<GuideType | null>((sp.get("type") as GuideType) || null);
  const [text, setText] = useState("");
  const dq = useDebounced(text.trim(), 300);
  const q = useAsync(() => api.guides.list({ type: type ?? undefined, q: dq || undefined }), [type, dq]);
  return (
    <Screen className="max-w-3xl">
      <PageHead title={t("가이드")} soft={t("한 번 배워 두면")} strong={t("두고두고 쓰는 기본기")} sub={t("한 번 배워 두면 모든 요리에 쓰는 기본기예요.")} />
      <label className="mt-[22px] flex h-[50px] items-center gap-2.5 rounded-[16px] border border-line px-4 focus-within:border-sage">
        <SearchIcon size={20} />
        <span className="sr-only">{t("가이드 찾기")}</span>
        <input value={text} onChange={(e) => setText(e.target.value)} type="search" placeholder={t("예: 칼질, 누룩, 소금물")} className="h-full flex-1 bg-transparent text-[16px] !outline-none placeholder:text-muted" />
      </label>
      <div className="mt-3 flex flex-wrap gap-x-2" role="group" aria-label={t("가이드 종류")}>
        <Chip soft selected={type === null} onClick={() => setType(null)}>{t("모두")}</Chip>
        {GUIDE_TYPES.map((gt) => <Chip soft key={gt} selected={type === gt} onClick={() => setType(gt)}>{guideTypeLabel[gt]}</Chip>)}
      </div>
      <div className="mt-4">
        {q.loading ? <Skeleton className="h-80" /> : q.error ? <ErrorState error={q.error} onRetry={q.reload} />
          : !q.data?.length ? <EmptyState emoji="📖" title={t("맞는 가이드가 없어요")} body={t("다른 낱말로 찾아보거나 종류를 바꿔 봐요.")} />
          : <div className="grid gap-2">{q.data.map((g) => <GuideRow key={g.slug} g={g} />)}</div>}
      </div>
    </Screen>
  );
}

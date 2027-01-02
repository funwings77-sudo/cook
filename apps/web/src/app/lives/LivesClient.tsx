"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/hooks";
import { Headline, Note, Screen, SecondaryButton, TopBar } from "@/components/ui";
import { EmptyState, ErrorState, Skeleton } from "@/components/states";
import { LiveCard } from "@/components/LiveCard";
import { t } from "@sotdam/shared";

type Tab = "UPCOMING" | "ENDED";

export function LivesClient() {
  const { user, ready } = useAuth();
  const [tab, setTab] = useState<Tab>("UPCOMING");
  const [page, setPage] = useState(0);
  const q = useAsync(() => api.lives.list({ status: tab, page }), [tab, page, user?.id], ready);
  return (
    <Screen>
      <TopBar title={t("라이브")} right={user ? <SecondaryButton href="/me/lives">{t("내 라이브")}</SecondaryButton> : undefined} />
      <Headline className="mt-2" soft={t("크리에이터와 함께")} strong={t("라이브 강좌")} />
      <p className="mt-1.5 text-[15px] leading-[23px] text-muted">{t("크리에이터와 같은 시간에 함께 만들어요.")}</p>
      <div className="segment mt-5" role="tablist" aria-label={t("라이브 보기")}>
        <button type="button" role="tab" aria-selected={tab === "UPCOMING"} onClick={() => { setTab("UPCOMING"); setPage(0); }}>{t("다가오는 라이브")}</button>
        <button type="button" role="tab" aria-selected={tab === "ENDED"} onClick={() => { setTab("ENDED"); setPage(0); }}>{t("다시 보기")}</button>
      </div>
      <div className="mt-5">
        {!ready || q.loading ? (
          <div className="space-y-3" aria-busy="true" aria-label={t("불러오는 중이에요")}>{[0, 1, 2].map((i) => <Skeleton key={i} className="h-32" />)}</div>
        ) : q.error ? <ErrorState error={q.error} onRetry={q.reload} />
          : !q.data?.items.length ? (
            <EmptyState emoji="📺" title={tab === "UPCOMING" ? t("예정된 라이브가 없어요") : t("다시 볼 수 있는 라이브가 없어요")}
              body={tab === "UPCOMING" ? t("새 라이브가 열리면 여기에 보여요.") : t("끝난 라이브에 다시 보기가 연결되면 여기에 모여요.")} />
          ) : (
            <>
              <ul className="grid gap-3">{q.data.items.map((l) => <li key={l.id}><LiveCard l={l} /></li>)}</ul>
              {(q.data.page > 0 || (q.data.page + 1) * q.data.size < q.data.total) && (
                <div className="mt-5 flex justify-center gap-2">
                  <SecondaryButton disabled={page === 0} onClick={() => setPage((p) => p - 1)}>{t("이전")}</SecondaryButton>
                  <SecondaryButton disabled={(page + 1) * q.data.size >= q.data.total} onClick={() => setPage((p) => p + 1)}>{t("다음")}</SecondaryButton>
                </div>
              )}
            </>
          )}
      </div>
      <Note icon="clock">{t("라이브는 크리에이터가 쓰는 방송 서비스에서 열려요. 입장 버튼은 시작 10분 전부터 눌러요.")}</Note>
    </Screen>
  );
}

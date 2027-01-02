"use client";

import Link from "next/link";
import { useState } from "react";
import type { TesterCampaign } from "@sotdam/shared";
import { t } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/hooks";
import { dateText } from "@/lib/format";
import { testerAppStatusLabel, testerCampaignStatusLabel } from "@/lib/labels";
import { Note, Screen, SecondaryButton } from "@/components/ui";
import { EmptyState, ErrorState, Skeleton } from "@/components/states";
import { PageHead } from "@/components/v3ui";
import { AdLabel, StatusPill } from "@/components/v4ui";
import { Cover } from "@/components/Cover";

export function TesterCampaignCard({ c }: { c: TesterCampaign }) {
  return (
    <Link href={`/testers/${c.id}`} className="card block h-full p-1.5 pb-3">
      <div className="relative aspect-[4/3] overflow-hidden rounded-[15px]">
        <Cover src={c.product.imageUrl} alt={c.product.title} />
        <AdLabel className="absolute left-2 top-2" />
      </div>
      <div className="mt-2.5 flex flex-wrap gap-1.5 px-1.5">
        <StatusPill tone={c.status === "RECRUITING" ? "dark" : "plain"}>{testerCampaignStatusLabel[c.status]}</StatusPill>
        {c.myApplication && <StatusPill tone="ok">{testerAppStatusLabel[c.myApplication.status]}</StatusPill>}
      </div>
      <h3 className="mt-1 px-1.5 line-clamp-2 text-[17px] font-bold leading-snug">{c.title}</h3>
      <p className="px-1.5 text-[13px] text-muted">{c.brand.displayName}, {t("{n}명 모집, 지원 {applicants}명", { n: c.slots, applicants: c.applicants })}</p>
      <p className="px-1.5 text-[13px] text-muted">{t("{date}까지 지원", { date: dateText(c.applyBy) })}</p>
    </Link>
  );
}

export function TestersClient() {
  const { user, ready } = useAuth();
  const [page, setPage] = useState(0);
  const q = useAsync(() => api.testers.list({ page }), [page, user?.id], ready);
  return (
    <Screen>
      <PageHead title={t("체험단")} soft={t("먼저 써 보고")} strong={t("솔직하게 리뷰해요")} sub={t("브랜드 상품을 무료로 먼저 써 보고 솔직한 리뷰를 남겨요.")} action={user ? <SecondaryButton href="/me/testers">{t("내 체험단")}</SecondaryButton> : undefined} />
      <div className="mt-5">
        {!ready || q.loading ? <div className="grid grid-cols-2 gap-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-64" />)}</div>
          : q.error ? <ErrorState error={q.error} onRetry={q.reload} />
          : !q.data?.items.length ? <EmptyState emoji="🎁" title={t("지금 모집하는 체험단이 없어요")} body={t("새 모집이 열리면 여기에 보여요.")} />
          : (
            <>
              <ul className="grid grid-cols-2 gap-3">{q.data.items.map((c) => <li key={c.id}><TesterCampaignCard c={c} /></li>)}</ul>
              {(page > 0 || (page + 1) * q.data.size < q.data.total) && (
                <div className="mt-5 flex justify-center gap-2">
                  <SecondaryButton disabled={page === 0} onClick={() => setPage((p) => p - 1)}>{t("이전")}</SecondaryButton>
                  <SecondaryButton disabled={(page + 1) * q.data.size >= q.data.total} onClick={() => setPage((p) => p + 1)}>{t("다음")}</SecondaryButton>
                </div>
              )}
            </>
          )}
      </div>
      <Note icon="megaphone">{t("체험단은 브랜드가 상품을 무료로 주는 광고 활동이에요. 체험단 리뷰에는 ‘체험단’ 표시가 붙어요.")}</Note>
    </Screen>
  );
}

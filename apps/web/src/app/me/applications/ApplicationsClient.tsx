"use client";

import Link from "next/link";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/hooks";
import { dateText } from "@/lib/format";
import { applicationStatusLabel } from "@/lib/labels";
import { Screen, SecondaryButton } from "@/components/ui";
import { EmptyState, ErrorState, LoginPrompt, Skeleton } from "@/components/states";
import { t } from "@sotdam/shared";
import { PageHead } from "@/components/v3ui";

export function ApplicationsClient() {
  const { user, ready } = useAuth();
  const q = useAsync(() => api.jobs.myApplications(), [user?.id], ready && !!user);
  return (
    <Screen className="max-w-2xl">
      <PageHead title={t("지원 내역")} back="/me" soft={t("내가 지원한")} strong={t("일자리 모아 보기")} />
      <div className="mt-6">
        {!ready ? <Skeleton className="h-48" /> : !user ? <LoginPrompt what={t("지원한 공고와 진행 상황을 볼 수 있어요")} next="/me/applications" />
          : q.loading ? <Skeleton className="h-48" /> : q.error ? <ErrorState error={q.error} onRetry={q.reload} />
          : !q.data?.length ? <EmptyState emoji="📨" title={t("아직 지원한 공고가 없어요")} action={<SecondaryButton href="/jobs">{t("공고 보기")}</SecondaryButton>} />
          : (
            <ul className="divide-y divide-line rounded-[18px] glass">
              {q.data.map((a) => (
                <li key={a.id}>
                  <Link href={`/jobs/${a.job.id}`} className="flex min-h-16 items-center gap-3 px-4 py-3">
                    <span className="min-w-0 flex-1">
                      <span className="block font-bold">{a.job.title}</span>
                      <span className="block text-[13px] text-muted">{a.job.studio.name} · {t("{date} 지원", { date: dateText(a.createdAt) })}{a.certificates.length ? ` · ${t("확인서 {n}개", { n: a.certificates.length })}` : ""}</span>
                    </span>
                    <span className={`shrink-0 rounded-full px-3 py-1 text-[13px] font-bold ${a.status === "HIRED" ? "bg-olive text-white" : a.status === "INTERVIEW" ? "bg-tile-butter" : "bg-stone"}`}>{applicationStatusLabel[a.status]}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
      </div>
    </Screen>
  );
}

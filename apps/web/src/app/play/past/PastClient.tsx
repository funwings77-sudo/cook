"use client";

import Link from "next/link";
import { t } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { dateText } from "@/lib/format";
import { useAsync } from "@/lib/hooks";
import { guestKey } from "@/lib/play";
import { Screen } from "@/components/ui";
import { EmptyState, ErrorState, Skeleton } from "@/components/states";
import { PageHead } from "@/components/v3ui";
import { LockIcon } from "@/components/Icons";

export function PastClient() {
  const { user, ready } = useAuth();
  const q = useAsync(() => api.puzzles.past(guestKey()), [user?.id], ready);
  const d = q.data;
  return (
    <Screen>
      <PageHead title={t("지난 문제")} strong={t("놓친 문제를 풀어요")} sub={!d ? undefined : d.unlimited ? t("구독 중이라 모두 풀 수 있어요.") : t("하루에 1개는 무료예요. 오늘 {n}개 남았어요.", { n: d.leftToday })} />
      <div className="mt-5">
        {!d && q.error ? <ErrorState error={q.error} onRetry={q.reload} /> : !d ? <Skeleton className="h-80 rounded-[24px]" />
          : !d.items.length ? <EmptyState emoji="📅" title={t("아직 지난 문제가 없어요")} /> : (
            <ul className="space-y-2">
              {d.items.map((x) => {
                const row = (
                  <>
                    <span className="min-w-0 flex-1"><span className="block text-[16px] font-semibold tracking-[-0.4px]">{dateText(x.date)}</span>{x.answer && <span className="block text-[14px] leading-5 text-muted">{x.answer}</span>}</span>
                    <span className="text-[15px] font-semibold">{x.state === "WON" ? t("{n}점", { n: x.score }) : x.state === "LOST" ? t("0점") : x.state === "PLAYING" ? t("이어서 풀기") : x.open ? t("맞혀 보기") : <LockIcon size={18} />}</span>
                  </>
                );
                const cls = "flex min-h-[72px] items-center gap-3 rounded-[20px] border border-line px-[18px] py-2.5";
                return <li key={x.date}>{x.open ? <Link href={`/play/${x.date}`} className={`sd-press ${cls}`}>{row}</Link> : <div className={`${cls} opacity-60`}>{row}<span className="sr-only">{t("내일 다시 열 수 있어요")}</span></div>}</li>;
              })}
            </ul>
          )}
        {d && !d.unlimited && d.leftToday === 0 && d.items.some((x) => !x.open) && (
          <p className="mt-4 text-center text-[15px] text-muted">{t("내일 다시 1개를 풀 수 있어요.")} <Link href="/pricing" className="underline">{t("구독하면 모두 풀 수 있어요")}</Link></p>
        )}
      </div>
    </Screen>
  );
}

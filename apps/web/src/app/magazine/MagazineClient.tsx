"use client";

import Link from "next/link";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/hooks";
import { Screen } from "@/components/ui";
import { EmptyState, ErrorState, Skeleton } from "@/components/states";
import { PageHead } from "@/components/v3ui";
import { Cover } from "@/components/Cover";
import { t } from "@sotdam/shared";

export function MagazineClient() {
  const { user, ready } = useAuth();
  const q = useAsync(() => api.magazine.list(), [user?.id], ready);
  const [first, ...rest] = q.data ?? [];
  return (
    <Screen>
      <PageHead title={t("매거진")} soft={t("매달 한 권,")} strong={t("계절을 담은 매거진")} sub={t("매달 한 권, 계절의 레시피와 발효 이야기를 엮어요.")} />
      <div className="mt-[22px]">
        {!ready || q.loading ? <div className="space-y-3"><Skeleton className="h-72" /><Skeleton className="h-40" /></div>
          : q.error ? <ErrorState error={q.error} onRetry={q.reload} />
          : !first ? <EmptyState emoji="📰" title={t("아직 나온 호가 없어요")} body={t("첫 호가 나오면 여기에 보여요.")} />
          : (
            <>
              <Link href={`/magazine/${encodeURIComponent(first.slug)}`} className="sd-press block overflow-hidden rounded-[22px] border border-line">
                <div className="aspect-[16/9]"><Cover src={first.coverUrl} alt={first.title} iconSize={56} /></div>
                <div className="p-[18px]">
                  <p className="text-[14px] leading-5 text-muted">{first.month}, {t("이번 호")}</p>
                  <h2 className="mt-[3px] text-[21px] font-semibold leading-[29px] tracking-[-0.7px]">{first.title}</h2>
                  <p className="mt-1 line-clamp-3 text-[15px] leading-[23px] text-muted">{first.intro}</p>
                </div>
              </Link>
              {rest.length > 0 && (
                <ul className="mt-[22px] grid grid-cols-2 gap-x-3 gap-y-5">
                  {rest.map((m) => (
                    <li key={m.slug}>
                      <Link href={`/magazine/${encodeURIComponent(m.slug)}`} className="block">
                        <div className="aspect-[3/4] overflow-hidden rounded-[20px]"><Cover src={m.coverUrl} alt={m.title} /></div>
                        <p className="mt-2.5 text-[14px] leading-5 text-muted">{m.month}</p>
                        <h3 className="line-clamp-2 text-[16px] font-semibold leading-[22px] tracking-[-0.4px]">{m.title}</h3>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
      </div>
      <p className="mt-[22px] text-[14px] leading-5 text-muted">{t("무료로는 각 호의 첫 이야기를 볼 수 있고, 구독하면 전체를 볼 수 있어요.")}</p>
    </Screen>
  );
}

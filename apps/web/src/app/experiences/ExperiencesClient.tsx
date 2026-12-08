"use client";

import Link from "next/link";
import { regionLabel, t, won } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/hooks";
import { minutesText } from "@/lib/format";
import { Cover } from "@/components/Cover";
import { Screen } from "@/components/ui";
import { PageHead } from "@/components/v3ui";
import { CardGridSkeleton, EmptyState, ErrorState } from "@/components/states";

export function ExperiencesClient() {
  const { user, ready } = useAuth();
  const q = useAsync(() => api.experiences.list(), [user?.id], ready);
  // 성인 전용 체험은 성인 확인을 한 사람에게만(서버도 거르지만 한 번 더)
  const list = (q.data ?? []).filter((e) => !e.adultOnly || user?.adultVerified);
  return (
    <Screen>
      <PageHead title={t("체험")} soft={t("양조장과 스튜디오에서")} strong={t("직접 만들어 봐요")} />
      <div className="mt-6">
        {q.loading || !ready ? <CardGridSkeleton count={4} /> : q.error ? <ErrorState error={q.error} onRetry={q.reload} />
          : !list.length ? <EmptyState emoji="🏡" title={t("지금 열린 체험이 없어요")} body={t("곧 새로운 체험이 올라와요.")} />
          : (
            <div className="grid gap-4">
              {list.map((e) => (
                <Link key={e.id} href={`/experiences/${e.id}`} className="block overflow-hidden rounded-[18px] bg-stone">
                  <div className="aspect-[16/9]"><Cover src={e.coverUrl} alt={e.title} category={e.adultOnly ? "FERMENTATION" : "COOKING"} /></div>
                  <div className="p-5">
                    <h2 className="font-serif text-lg font-bold">{e.title}</h2>
                    <p className="text-[14px] text-muted">{regionLabel(e.region)} · {minutesText(e.minutes)} · {e.host.displayName}</p>
                    <p className="mt-2 line-clamp-2 text-[15px]">{e.summary}</p>
                    <p className="mt-3 font-extrabold">{won(e.priceKrw)} <span className="text-[14px] font-normal text-muted">{t("/ 1명")}</span></p>
                  </div>
                </Link>
              ))}
            </div>
          )}
      </div>
    </Screen>
  );
}

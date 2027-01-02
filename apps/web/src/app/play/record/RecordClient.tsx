"use client";

import Link from "next/link";
import { t } from "@sotdam/shared";
import { gt } from "@sotdam/shared/games";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/hooks";
import { guestKey } from "@/lib/play";
import { weekRange } from "@/lib/playDays";
import { useGameLocale } from "@/lib/playRoom";
import { Cover } from "@/components/Cover";
import { Tray } from "@/components/play/Tray";
import { PageHead } from "@/components/v3ui";
import { Screen } from "@/components/ui";
import { ErrorState, Skeleton } from "@/components/states";

/** 지난 상차림 · 요리 도감(놀이에서 만난 요리, 실제로 만들었으면 숟가락 표시) */
export function RecordClient() {
  const { user, ready } = useAuth(), l = useGameLocale();
  const q = useAsync(() => api.play.record(guestKey()), [user?.id], ready), d = q.data;
  return (
    <Screen>
      <PageHead title={t("내 놀이 기록")} back="/play" strong={t("내가 차린 상")} />
      {!d ? q.error ? <div className="mt-5"><ErrorState error={q.error} onRetry={q.reload} /></div> : <Skeleton className="mt-5 h-[420px] rounded-[24px]" /> : (
        <>
          <div className="mt-5 space-y-6">{d.weeks.map((w, i) => <Tray key={w.from} tray={w} title={i ? weekRange(w.from, w.to) : t("이번 주 상차림")} />)}</div>
          <p className="mt-3 text-[15px] text-muted">{t("놀이에서 만난 요리를 그날 만들고 기록하면 그릇에 음식이 담겨요.")}{!user && ` ${t("로그인하면 기록이 계정에 남아요.")}`}</p>
          <h2 className="mt-8 text-[20px] font-bold">{t("요리 도감")}</h2>
          <p className="mt-1 text-[16px] text-muted">{t("{total}가지 중 {n}가지를 만났어요.", { total: d.total, n: d.dishes.length })}</p>
          <ul className="mt-3 grid grid-cols-3 gap-3">
            {d.dishes.map((x) => (
              <li key={x.code}>
                <Link href={`/recipes/${x.slug}`} className="block text-center text-[15px] font-semibold">
                  <span className="relative block aspect-[4/3] overflow-hidden rounded-[14px]"><Cover src={x.photo} alt="" food />{x.cooked && <span role="img" aria-label={t("만들어 봤어요")} className="absolute right-1 top-1 flex h-8 w-8 items-center justify-center rounded-full bg-white text-[18px]">🥄</span>}</span>
                  <span className="mt-1 block [word-break:keep-all]">{l ? gt(x.name) : x.name}</span>
                </Link>
              </li>
            ))}
            {Array.from({ length: Math.max(0, d.total - d.dishes.length) }, (_, i) => <li key={`q${i}`} className="text-center text-[15px] text-muted"><span aria-hidden className="flex aspect-[4/3] items-center justify-center rounded-[14px] bg-[#f4ede2] text-[24px] font-bold text-[#8a7455]">?</span>{t("아직")}</li>)}
          </ul>
        </>
      )}
    </Screen>
  );
}

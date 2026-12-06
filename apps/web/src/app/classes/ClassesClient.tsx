"use client";

import Link from "next/link";
import type { ClassCourse } from "@sotdam/shared";
import { t, won } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/hooks";
import { level, minutesText } from "@/lib/format";
import { Cover } from "@/components/Cover";
import { Screen } from "@/components/ui";
import { PageHead } from "@/components/v3ui";
import { CardGridSkeleton, EmptyState, ErrorState } from "@/components/states";

export function ClassesClient() {
  const q = useAsync(() => api.classes.list(), []);
  return (
    <Screen>
      <PageHead title={t("클래스")} soft={t("셰프와 장인에게")} strong={t("차근차근 배워요")} />
      <div className="mt-6">
        {q.loading ? <CardGridSkeleton count={4} /> : q.error ? <ErrorState error={q.error} onRetry={q.reload} />
          : !q.data?.length ? <EmptyState emoji="🎓" title={t("곧 클래스가 열려요")} />
          : <div className="grid gap-4">{q.data.map((c) => <ClassCard key={c.id} c={c} />)}</div>}
      </div>
    </Screen>
  );
}

function ClassCard({ c }: { c: ClassCourse }) {
  const { user } = useAuth();
  const included = c.includedInMaster && user?.plan === "MASTER";
  return (
    <Link href={`/classes/${c.id}`} className="group block overflow-hidden rounded-[18px] glass">
      <div className="aspect-[16/9]"><Cover src={c.coverUrl} alt={c.title} /></div>
      <div className="p-5">
        <h2 className="font-serif text-lg font-bold">{c.title}</h2>
        <p className="text-[14px] text-muted">{c.creator.displayName} · {t("{n}강", { n: c.lessons })} · {minutesText(c.minutes)} · {level(c.level)}</p>
        <p className="mt-2 line-clamp-2 text-[15px]">{c.summary}</p>
        <div className="mt-4 flex items-center justify-between gap-3">
          <p className="font-extrabold">{included ? t("마스터 구독에 포함") : won(c.priceKrw)}{c.includedInMaster && !included && <span className="block text-[13px] font-normal text-muted">{t("마스터 구독이면 무료예요")}</span>}</p>
          <span className="inline-flex min-h-12 items-center rounded-[18px] bg-stone px-5 text-[15px] font-bold">{t("강의 보기")}</span>
        </div>
      </div>
    </Link>
  );
}

"use client";

import Link from "next/link";
import type { Guide } from "@sotdam/shared";
import { regionLabel, serverWord, t } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { errorKind } from "@/lib/errors";
import { dateText, minutesText } from "@/lib/format";
import { guideTypeLabel } from "@/lib/labels";
import { Screen, SectionTitle, Tag } from "@/components/ui";
import { Cover } from "@/components/Cover";
import { FeedGrid } from "@/components/FeedGrid";
import { EmptyState, ErrorState, Skeleton } from "@/components/states";
import { SafetyNotice } from "@/components/v3ui";
import { TopBar } from "@/components/TopBar";

export function GuideClient({ slug }: { slug: string }) {
  const q = useAsync(() => api.guides.get(slug), [slug]);
  return (
    <Screen className="max-w-3xl">
      <TopBar title={t("가이드")} backHref="/guides" />
      {q.loading ? <Skeleton className="mt-4 h-96" />
        : q.error ? <div className="mt-4">{errorKind(q.error) === "notfound" ? <EmptyState emoji="📖" title={t("가이드를 찾을 수 없어요")} /> : <ErrorState error={q.error} onRetry={q.reload} />}</div>
        : q.data ? <Body g={q.data} /> : null}
    </Screen>
  );
}

function Body({ g }: { g: Guide }) {
  return (
    <article className="mt-2">
      {g.coverUrl && <div className="aspect-[16/9] overflow-hidden rounded-[20px]"><Cover src={g.coverUrl} alt={g.title} /></div>}
      <div className="mt-4 flex flex-wrap gap-2">
        <Tag>{guideTypeLabel[g.type]}</Tag>
        {g.region && <Tag>{regionLabel(g.region)}</Tag>}
        <Tag>{t("{time} 읽기", { time: minutesText(g.minutes) })}</Tag>
      </div>
      <h1 className="mt-3 text-[25px] font-semibold leading-[35px] tracking-[-0.9px]">{g.title}</h1>
      <p className="mt-1.5 text-[15px] leading-[23px] text-muted">{g.summary}</p>

      {g.type === "FOLK_DRINK" && (
        <SafetyNotice className="mt-5" title={t("술은 성인만, 판매에는 면허가 필요해요")}>
          {t("판매하려면 주류 제조면허가 필요해요. 집에서 증류하는 방법은 다루지 않아요.")} <Link href="/safety" className="underline">{t("담금주 안전 수칙")}</Link>
        </SafetyNotice>
      )}
      {g.type === "SAFETY" && <SafetyNotice className="mt-5" title={t("안전을 위한 가이드예요")}>{t("읽고 나서 아이와 함께 한 번 더 확인해요.")}</SafetyNotice>}

      <div className="mt-[26px] space-y-[26px]">
        {g.sections.map((s, i) => (
          <section key={i}>
            <h2 className="sd-text-section">{s.heading}</h2>
            {s.imageUrl && <div className="mt-3 aspect-[16/9] overflow-hidden rounded-[20px]"><Cover src={s.imageUrl} alt={s.heading} /></div>}
            {s.videoUrl && <video src={s.videoUrl} controls muted playsInline preload="metadata" className="mt-3 aspect-video w-full rounded-[20px] bg-black" />}
            <p className="mt-2 whitespace-pre-line text-[16px] leading-[25px]">{s.text}</p>
            {s.tip && <p className="mt-3 rounded-[18px] bg-sd-brand-weak px-4 py-3.5 text-[15px] leading-[23px]"><b className="font-semibold">{t("도움말")}</b>, {s.tip}</p>}
          </section>
        ))}
      </div>

      {g.relatedRecipes.length > 0 && (
        <>
          <SectionTitle>{t("이 가이드로 만들어 볼 레시피")}</SectionTitle>
          <FeedGrid items={g.relatedRecipes} />
        </>
      )}
      {g.sources.length > 0 && (
        <div className="mt-8 text-[13px] text-muted">
          <p className="font-semibold">{t("출처")}</p>
          <ul className="mt-1 list-disc pl-5">{g.sources.map((s, i) => <li key={i}>{serverWord(s)}</li>)}</ul>
        </div>
      )}
      <p className="mt-3 text-[13px] text-muted">{t("{date} 고침", { date: dateText(g.updatedAt) })}</p>
    </article>
  );
}

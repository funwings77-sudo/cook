"use client";

import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/hooks";
import { errorKind } from "@/lib/errors";
import { Screen } from "@/components/ui";
import { EmptyState, ErrorState, Skeleton } from "@/components/states";
import { FeedGrid } from "@/components/FeedGrid";
import { PaywallSheet } from "@/components/PaywallSheet";
import { Cover } from "@/components/Cover";
import { Glyph, LockIcon } from "@/components/Icons";
import { TopBar } from "@/components/TopBar";
import { t } from "@sotdam/shared";

export function IssueClient({ slug }: { slug: string }) {
  const { user, ready } = useAuth();
  const q = useAsync(() => api.magazine.get(slug), [slug, user?.id], ready);
  const [paywall, setPaywall] = useState(false);
  const m = q.data;
  return (
    <Screen>
      <TopBar title={t("매거진")} backHref="/magazine" />
      {!ready || q.loading ? <Skeleton className="mt-4 h-96" />
        : q.error ? <div className="mt-4">{errorKind(q.error) === "notfound" ? <EmptyState emoji="📰" title={t("이 호를 찾을 수 없어요")} /> : <ErrorState error={q.error} onRetry={q.reload} />}</div>
        : m ? (
          <article className="mx-auto mt-2 max-w-2xl">
            <div className="aspect-[16/9] overflow-hidden rounded-[20px]"><Cover src={m.coverUrl} alt={m.title} iconSize={56} /></div>
            <p className="mt-4 text-[14px] text-muted">{m.month}</p>
            <h1 className="text-[25px] font-semibold leading-[35px] tracking-[-0.9px]">{m.title}</h1>
            <p className="mt-1.5 text-[15px] leading-[23px] text-muted">{m.intro}</p>
            {m.sections.map((s, i) => (
              <section key={i} className="mt-[30px]">
                <h2 className="sd-text-section">{s.heading}</h2>
                <p className="mt-2 whitespace-pre-line text-[16px] leading-[25px]">{s.body}</p>
                {s.recipes.length > 0 && <div className="mt-5"><FeedGrid items={s.recipes} /></div>}
                {s.guideSlugs.length > 0 && (
                  <ul className="mt-4 flex flex-wrap gap-2">
                    {s.guideSlugs.map((g) => <li key={g}><Link href={`/guides/${encodeURIComponent(g)}`} className="inline-flex min-h-[44px] items-center rounded-[14px] border border-line px-4 text-[15px] font-semibold"><Glyph e="📖" size={17} className="mr-1.5" />{t("가이드 읽기")}</Link></li>)}
                  </ul>
                )}
              </section>
            ))}
            {m.locked && (
              <button type="button" onClick={() => setPaywall(true)} className="mt-[30px] flex w-full items-center gap-[13px] rounded-[22px] bg-sd-brand-weak p-[18px] text-left">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[15px] bg-white"><LockIcon /></span>
                <span className="flex-1">
                  <span className="block text-[16px] font-semibold">{t("나머지 이야기는 구독하면 볼 수 있어요")}</span>
                  <span className="block text-[14px] text-muted">{t("첫 이야기는 무료예요.")}</span>
                </span>
              </button>
            )}
          </article>
        ) : null}
      <PaywallSheet open={paywall} onClose={() => setPaywall(false)} title={t("매거진 전체는 구독 혜택이에요")}
        reason={t("구독하면 매달 나오는 매거진의 모든 이야기를 볼 수 있어요.")}
        perks={[t("매거진 모든 호 전체 보기"), t("모든 구독 레시피의 전체 단계"), t("광고 없이 보기")]} />
    </Screen>
  );
}

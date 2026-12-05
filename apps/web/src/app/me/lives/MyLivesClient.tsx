"use client";

import Link from "next/link";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/hooks";
import { Screen, SectionTitle } from "@/components/ui";
import { EmptyState, ErrorState, LoginPrompt, Skeleton } from "@/components/states";
import { PageHead } from "@/components/v3ui";
import { LiveCard } from "@/components/LiveCard";
import { ArrowLeft } from "@/components/Icons";

export function MyLivesClient() {
  const { user, ready } = useAuth();
  const q = useAsync(() => api.lives.mine(), [user?.id], ready && !!user);
  const upcoming = (q.data ?? []).filter((l) => l.status === "SCHEDULED" || l.status === "LIVE");
  const past = (q.data ?? []).filter((l) => l.status === "ENDED" || l.status === "CANCELED");
  return (
    <Screen>
      <Link href="/me" className="inline-flex min-h-12 items-center gap-2 font-bold"><ArrowLeft size={20} /> 나</Link>
      <PageHead title="내 라이브" sub="신청했거나 산 라이브를 모아 봐요." />
      <div className="mt-5">
        {!ready ? <Skeleton className="h-40" />
          : !user ? <LoginPrompt what="신청한 라이브를 볼 수 있어요" next="/me/lives" />
          : q.loading ? <div className="space-y-3">{[0, 1].map((i) => <Skeleton key={i} className="h-32" />)}</div>
          : q.error ? <ErrorState error={q.error} onRetry={q.reload} />
          : !q.data?.length ? <EmptyState emoji="📺" title="신청한 라이브가 없어요" body="마음에 드는 라이브에 참석 신청을 해 봐요." action={<Link href="/lives" className="inline-flex min-h-12 items-center rounded-[28px] bg-inverse px-6 font-bold text-inverse-fg">라이브 보러 가기</Link>} />
          : (
            <>
              <SectionTitle>다가오는 라이브</SectionTitle>
              {upcoming.length ? <ul className="grid gap-3 md:grid-cols-2">{upcoming.map((l) => <li key={l.id}><LiveCard l={l} /></li>)}</ul>
                : <p className="text-muted">다가오는 라이브가 없어요.</p>}
              {past.length > 0 && (
                <>
                  <SectionTitle>지난 라이브</SectionTitle>
                  <ul className="grid gap-3 md:grid-cols-2">{past.map((l) => <li key={l.id}><LiveCard l={l} /></li>)}</ul>
                </>
              )}
            </>
          )}
      </div>
    </Screen>
  );
}

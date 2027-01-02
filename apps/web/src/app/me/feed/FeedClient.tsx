"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { RecipeCard } from "@sotdam/shared";
import { t } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/hooks";
import { Screen, SecondaryButton } from "@/components/ui";
import { FeedGrid } from "@/components/FeedGrid";
import { CardGridSkeleton, EmptyState, ErrorState, LoginPrompt, Skeleton } from "@/components/states";
import { PageHead } from "@/components/v3ui";
import { ShieldIcon } from "@/components/Icons";

export function FeedClient() {
  const { user, ready } = useAuth();
  const following = useAsync(() => api.creators.following(), [user?.id], ready && !!user);
  const [items, setItems] = useState<RecipeCard[]>([]);
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!ready || !user) { setLoading(false); return; }
    let alive = true;
    setLoading(true); setError(null);
    api.creators.feed(page).then((p) => {
      if (!alive) return;
      setItems((xs) => (page === 0 ? p.items : [...xs, ...p.items.filter((n) => !xs.some((x) => x.id === n.id))]));
      setTotal(p.total); setLoading(false);
    }, (e) => { if (alive) { setError(e); setLoading(false); } });
    return () => { alive = false; };
  }, [ready, user, page, tick]);

  return (
    <Screen>
      <PageHead title={t("팔로우 피드")} back="/me" soft={t("팔로우한 크리에이터의")} strong={t("새 레시피")} sub={t("팔로우한 크리에이터의 새 레시피예요.")} />
      {!ready ? <Skeleton className="mt-6 h-64" /> : !user ? <div className="mt-6"><LoginPrompt what={t("팔로우한 크리에이터의 새 레시피를 모아 볼 수 있어요")} next="/me/feed" /></div> : (
        <>
          {following.data && following.data.length > 0 && (
            <div className="mt-5 flex flex-wrap gap-2" aria-label={t("팔로우한 크리에이터")}>
              {following.data.map((c) => (
                <Link key={c.id} href={`/creators/${encodeURIComponent(c.handle)}`} className="inline-flex min-h-12 items-center rounded-[15px] border border-line bg-white px-4 text-[15px] font-medium">{c.displayName}{c.verified ? <ShieldIcon size={14} className="ml-1 inline align-[-2px] text-[#9a6b00]" /> : ""}</Link>
              ))}
            </div>
          )}
          <div className="mt-6">
            {loading && !items.length ? <CardGridSkeleton /> : error && !items.length ? <ErrorState error={error} onRetry={() => setTick((n) => n + 1)} />
              : !items.length ? <EmptyState emoji="👩‍🍳" title={t("팔로우한 크리에이터가 없어요")} body={t("레시피 화면에서 크리에이터 이름을 눌러 팔로우해 봐요.")}
                  action={<SecondaryButton href="/ranking">{t("인기 레시피 보기")}</SecondaryButton>} />
              : (
                <>
                  <FeedGrid items={items} />
                  {items.length < total && (
                    <button type="button" onClick={() => setPage((p) => p + 1)} disabled={loading} className="mt-6 min-h-12 w-full rounded-[15px] border border-line bg-white font-bold disabled:opacity-50">{loading ? t("불러오는 중…") : t("더 보기")}</button>
                  )}
                </>
              )}
          </div>
        </>
      )}
    </Screen>
  );
}

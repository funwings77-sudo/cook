"use client";

import type { RecipeCard } from "@sotdam/shared";
import { t } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync, useStorageTick } from "@/lib/hooks";
import { readSavedIds, writeSavedIds } from "@/lib/storage";
import { Screen, SecondaryButton, TopBar } from "@/components/ui";
import { FeedGrid } from "@/components/FeedGrid";
import { CardGridSkeleton, EmptyState, ErrorState, LoginPrompt, Skeleton } from "@/components/states";

/** 나 > 찜목록: 하트를 누른 레시피(최근 것부터). 여기서 하트를 한 번 더 누르면 바로 빠진다. */
export function SavedClient() {
  const { user, ready } = useAuth();
  return (
    <Screen>
      <TopBar backHref="/me" title={t("찜목록")} />
      <div className="mt-4">
        {!ready ? <Skeleton className="h-64" /> : !user ? <LoginPrompt what={t("찜한 레시피를 모아 볼 수 있어요")} next="/me/saved" /> : <SavedList key={user.id} />}
      </div>
    </Screen>
  );
}

function SavedList() {
  useStorageTick(); // 하트를 끄면 다시 그린다
  const q = useAsync<RecipeCard[]>(async () => {
    const list = await api.recipes.saved();
    writeSavedIds(list.map((r) => r.id)); // 하트 표시도 서버 목록과 같게
    return list;
  }, []);
  if (q.loading) return <CardGridSkeleton />;
  if (q.error) return <ErrorState error={q.error} onRetry={q.reload} />;
  const ids = new Set(readSavedIds());
  const items = (q.data ?? []).filter((r) => ids.has(r.id));
  if (!items.length) {
    return <EmptyState emoji="🤍" title={t("아직 찜한 레시피가 없어요")} body={t("레시피에서 하트를 누르면 여기에 모여요.")}
      action={<SecondaryButton href="/search">{t("레시피 찾기")}</SecondaryButton>} />;
  }
  return <FeedGrid items={items} />;
}

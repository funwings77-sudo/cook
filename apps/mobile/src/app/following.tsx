import { useCallback, useState } from "react";
import { View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import type { RecipeCard } from "@sotdam/shared";
import { api } from "@/lib/api";
import { visibleCards } from "@/lib/recipes";
import { requireLogin, useIsAdult, useUser } from "@/lib/session";
import { useAsync } from "@/lib/useAsync";
import { SecondaryButton } from "@/ui/Button";
import { CardGrid } from "@/ui/CardGrid";
import { Chip } from "@/ui/Chip";
import { Screen, Section } from "@/ui/Screen";
import { CardGridSkeleton, EmptyState, ErrorState } from "@/ui/States";

/** 팔로우 피드: 팔로우한 크리에이터의 새 레시피 + 팔로우 목록. */
export default function Following() {
  const user = useUser();
  const adult = useIsAdult();
  const [page, setPage] = useState(0);
  const [items, setItems] = useState<RecipeCard[]>([]);
  const feed = useAsync(
    async () => {
      const r = await api.creators.feed(page);
      setItems((l) => (page === 0 ? r.items : [...l, ...r.items.filter((x) => !l.some((y) => y.id === x.id))]));
      return r;
    },
    [page, user?.id],
    !!user,
  );
  const creators = useAsync(() => api.creators.following(), [user?.id], !!user);
  useFocusEffect(useCallback(() => (user ? creators.reload() : undefined), [user?.id])); // eslint-disable-line react-hooks/exhaustive-deps

  if (!user) {
    return (
      <Screen back title="팔로우" headline={{ soft: "팔로우한 크리에이터의", strong: "새 레시피" }}>
        <EmptyState icon="people-outline" title="로그인하면 팔로우한 크리에이터의 새 레시피가 모여요" action={<SecondaryButton label="로그인" onPress={() => requireLogin("팔로우는 로그인하면 쓸 수 있어요.")} />} />
      </Screen>
    );
  }
  return (
    <Screen back title="팔로우" headline={{ soft: "팔로우한 크리에이터의", strong: "새 레시피" }} onRefresh={() => (page === 0 ? feed.reload() : setPage(0))} refreshing={false}>
      {creators.data?.length ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {creators.data.map((c) => (
            <Chip key={c.id} label={c.displayName} onPress={() => router.push({ pathname: "/creators/[handle]", params: { handle: c.handle } })} />
          ))}
        </View>
      ) : null}
      <Section title="새 레시피">
        {feed.loading && !items.length ? (
          <CardGridSkeleton count={4} />
        ) : feed.error && !items.length ? (
          <ErrorState error={feed.error} onRetry={feed.reload} />
        ) : items.length ? (
          <>
            <CardGrid items={visibleCards(items, adult, true)} />
            {feed.data && items.length < feed.data.total ? <SecondaryButton label="더 보기" onPress={() => setPage((n) => n + 1)} /> : null}
          </>
        ) : (
          <EmptyState icon="people-outline" title="아직 팔로우한 크리에이터가 없어요" body="레시피 화면에서 크리에이터 이름을 눌러 팔로우해 보세요." />
        )}
      </Section>
    </Screen>
  );
}

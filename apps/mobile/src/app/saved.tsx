import { router } from "expo-router";
import { t } from "@sotdam/shared";
import { useSavedRecipes } from "@/lib/saveRecipe";
import { openLogin, useUser } from "@/lib/session";
import { SecondaryButton } from "@/ui/Button";
import { CardGrid } from "@/ui/CardGrid";
import { Screen } from "@/ui/Screen";
import { CardGridSkeleton, EmptyState, ErrorState } from "@/ui/States";

/** 나 > 찜목록: 하트를 누른 레시피(최근 것부터). 여기서 하트를 한 번 더 누르면 바로 빠진다. */
export default function Saved() {
  const user = useUser();
  const { items, loading, error, reload } = useSavedRecipes();
  return (
    <Screen back title={t("찜목록")} onRefresh={user ? reload : undefined} refreshing={false}>
      {!user ? (
        <EmptyState icon="heart-outline" title={t("찜한 레시피를 모아 볼 수 있어요")} action={<SecondaryButton label={t("로그인")} onPress={() => openLogin()} />} />
      ) : items.length ? (
        <CardGrid items={items} />
      ) : loading ? (
        <CardGridSkeleton count={4} />
      ) : error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : (
        <EmptyState
          icon="heart-outline"
          title={t("아직 찜한 레시피가 없어요")}
          body={t("레시피에서 하트를 누르면 여기에 모여요.")}
          action={<SecondaryButton label={t("레시피 찾기")} onPress={() => router.navigate("/search")} />}
        />
      )}
    </Screen>
  );
}

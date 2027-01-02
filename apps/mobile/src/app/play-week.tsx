import { router } from "expo-router";
import { countryName, t } from "@sotdam/shared";
import { flagEmoji } from "@/features/CountryRegionSheet";
import { CookPhotos } from "@/features/play/PlayMore";
import { api } from "@/lib/api";
import { dayLabel } from "@/lib/labels";
import { useAsync } from "@/lib/useAsync";
import { PrimaryButton } from "@/ui/Button";
import { Cover } from "@/ui/Cover";
import { Screen } from "@/ui/Screen";
import { EmptyState, ErrorState, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { usePalette } from "@/ui/theme";

/** 이번 주 한 솥 모임: 모두가 같은 요리를 만들고 나란히 본다. 순위는 없다 */
export default function PlayWeek() {
  const p = usePalette();
  const q = useAsync(() => api.puzzles.extras(), []);
  const w = q.data?.week;
  return (
    <Screen back title={t("이번 주 한 솥")} headline={{ strong: t("같은 요리, 서로 다른 솥") }} subtitle={w ? `${dayLabel(w.from)} – ${dayLabel(w.to)}` : undefined}>
      {!q.data && q.error ? <ErrorState error={q.error} onRetry={q.reload} /> : !q.data ? <Skeleton height={320} radius={24} /> : !w ? <EmptyState icon="restaurant-outline" title={t("이번 주 요리를 준비하고 있어요")} /> : (
        <>
          <Cover uri={w.recipe.coverUrl} category={w.recipe.category} style={{ width: "100%", aspectRatio: 4 / 3 }} rounded={24} />
          <Text variant="bodyBold" color={p.muted}>{flagEmoji(w.country)} {countryName[w.country] ?? w.country}</Text>
          <Text variant="title" accessibilityRole="header">{w.name}</Text>
          <Text variant="body">{w.story}</Text>
          <PrimaryButton large label={t("이 요리 만들기")} onPress={() => router.push({ pathname: "/recipe/[id]", params: { id: String(w.recipe.id) } })} />
          <Text variant="h2" accessibilityRole="header">{t("이번 주 완성 사진")}</Text>
          {w.photos.length ? <CookPhotos items={w.photos} showDish={false} /> : <Text variant="body" color={p.muted}>{t("요리를 끝내고 후기를 공개하면 여기에 보여요.")}</Text>}
        </>
      )}
    </Screen>
  );
}

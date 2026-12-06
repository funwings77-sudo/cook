import { StyleSheet, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { t } from "@sotdam/shared";
import { api, errorKind } from "@/lib/api";
import { visibleCards } from "@/lib/recipes";
import { requireLogin, useIsAdult, useUser } from "@/lib/session";
import { useAsync } from "@/lib/useAsync";
import { flavorLabel } from "@/lib/v4labels";
import { SecondaryButton } from "@/ui/Button";
import { CardGrid } from "@/ui/CardGrid";
import { Screen, Section } from "@/ui/Screen";
import { EmptyState, ErrorState, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { usePalette } from "@/ui/theme";
import { StatusPill } from "@/ui/V4";

/** 음료 한 가지: 설명 · 잘 맞는 맛 · 어울리는 레시피 · 직접 빚는 법. */
export default function DrinkDetail() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const p = usePalette();
  const user = useUser();
  const adult = useIsAdult();
  const res = useAsync(() => api.drinks.pairings(slug), [slug, user?.id, adult]);
  const d = res.data?.drink;
  if (!d) {
    return (
      <Screen back title={t("음료")}>
        {res.loading ? (
          <Skeleton height={240} />
        ) : errorKind(res.error) === "adult" ? (
          <AdultOnly />
        ) : errorKind(res.error) === "notFound" ? (
          <EmptyState icon="cafe-outline" title={t("음료를 찾을 수 없어요")} />
        ) : (
          <ErrorState error={res.error} onRetry={res.reload} />
        )}
      </Screen>
    );
  }
  if (d.alcoholic && !adult) {
    return (
      <Screen back title={t("음료")}>
        <AdultOnly />
      </Screen>
    );
  }
  return (
    <Screen back title={t("음료")} headline={{ soft: d.alcoholic ? `${t("술")}${d.abvRange ? ` · ${d.abvRange}` : ""}` : t("무알코올"), strong: d.name }}>
      <Text variant="body">{d.description}</Text>
      {d.flavors.length ? (
        <View style={{ gap: 6 }}>
          <Text variant="caption" color={p.muted}>
            {t("이런 맛 음식과 잘 맞아요")}
          </Text>
          <View style={styles.wrap}>
            {d.flavors.map((f) => (
              <StatusPill key={f} label={flavorLabel[f]} />
            ))}
          </View>
        </View>
      ) : null}
      {d.guideSlug ? <SecondaryButton label={t("직접 만드는 법 보기")} icon="book-outline" onPress={() => router.push({ pathname: "/guides/[slug]", params: { slug: d.guideSlug! } })} /> : null}
      <Section title={t("어울리는 레시피")}>
        {res.data?.recipes.length ? <CardGrid items={visibleCards(res.data.recipes, adult, true).slice(0, 8)} /> : <EmptyState icon="restaurant-outline" title={t("아직 고른 레시피가 없어요")} />}
      </Section>
      {d.alcoholic ? (
        <Text variant="caption" color={p.muted}>
          {t("지나친 음주는 건강에 해로워요. 임신 중이거나 운전할 때는 마시지 않아요.")}
        </Text>
      ) : null}
    </Screen>
  );
}

function AdultOnly() {
  return (
    <EmptyState
      icon="wine-outline"
      title={t("술은 성인 확인 뒤에 볼 수 있어요")}
      action={<SecondaryButton label={t("성인 확인하기")} onPress={() => requireLogin(t("성인 확인은 로그인한 뒤에 할 수 있어요.")) && router.push("/adult-verify")} />}
    />
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
});

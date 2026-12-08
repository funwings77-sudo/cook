import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { ingredientName, solarTermText, t } from "@sotdam/shared";
import { api } from "@/lib/api";
import { dayLabel, guideTypeLabel } from "@/lib/labels";
import { visibleCards } from "@/lib/recipes";
import { useIsAdult } from "@/lib/session";
import { useAsync } from "@/lib/useAsync";
import { CardGrid } from "@/ui/CardGrid";
import { IconButton, TextButton } from "@/ui/Button";
import { Chip } from "@/ui/Chip";
import { Screen, Section } from "@/ui/Screen";
import { CardGridSkeleton, EmptyState, ErrorState, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { glass, radius, size, usePalette } from "@/ui/theme";
import { GuideList } from "@/features/recipe/RecipeV4";

/** 제철: 이 달의 24절기 · 제철 재료 · 레시피 · 가이드. */
export default function Seasonal() {
  const p = usePalette();
  const adult = useIsAdult();
  const [month, setMonth] = useState(() => new Date().getMonth() + 1);
  const res = useAsync(() => api.seasonal.get(month), [month]);
  const f = res.data;
  const shift = (d: number) => setMonth((m) => ((m - 1 + d + 12) % 12) + 1);
  return (
    <Screen back title={t("제철")} headline={{ soft: t("지금 가장 맛있는"), strong: t("제철 재료") }} onRefresh={res.reload} refreshing={false}>
      <View style={styles.monthRow}>
        <IconButton icon="chevron-back" label={t("지난달")} onPress={() => shift(-1)} />
        <Text variant="h2" style={{ flex: 1 }} center accessibilityLiveRegion="polite">
          {t("{month}월", { month })}
        </Text>
        <IconButton icon="chevron-forward" label={t("다음 달")} onPress={() => shift(1)} />
      </View>
      {res.loading && !f ? (
        <>
          <Skeleton height={120} />
          <CardGridSkeleton count={4} />
        </>
      ) : res.error && !f ? (
        <ErrorState error={res.error} onRetry={res.reload} />
      ) : f ? (
        <>
          {f.solarTerms.map((term) => (
            <View key={term.name} style={[styles.term, glass(p)]}>
              <View style={styles.rowBetween}>
                <Text variant="serif">
                  {solarTermText(term).name}
                  {term.hanja ? <Text variant="caption" color={p.muted}>{`  ${term.hanja}`}</Text> : null}
                </Text>
                <Text variant="caption" color={p.muted}>
                  {dayLabel(term.date)}
                </Text>
              </View>
              <Text variant="body">{solarTermText(term).description}</Text>
              {term.foods.length ? (
                <Text variant="caption" color={p.muted}>
                  {t("이맘때 먹는 것: {foods}", { foods: solarTermText(term).foods.join(" · ") })}
                </Text>
              ) : null}
            </View>
          ))}
          <Section title={t("제철 재료")}>
            {f.ingredients.length ? (
              <View style={styles.wrap}>
                {f.ingredients.map((i) => (
                  <Chip key={i.slug} label={ingredientName(i)} onPress={() => router.push({ pathname: "/ingredients/[slug]", params: { slug: i.slug } })} />
                ))}
              </View>
            ) : (
              <Text variant="body" color={p.muted}>
                {t("이 달의 제철 재료를 준비하고 있어요.")}
              </Text>
            )}
          </Section>
          {f.monthFoods?.length ? (
            <Section title={t("농진청 이달의 식재료")}>
              <Text variant="caption" color={p.muted}>{t("고르는 법과 손질·보관법을 눌러서 볼 수 있어요.")}</Text>
              <GuideList guides={f.monthFoods} source={f.monthSource} />
            </Section>
          ) : null}
          {f.monthRecipes?.length ? (
            <Section title={t("농진청 이달의 레시피")}>
              <CardGrid items={visibleCards(f.monthRecipes, adult, true).slice(0, 8)} />
            </Section>
          ) : null}
          <Section title={t("제철 레시피")}>
            {f.recipes.length ? <CardGrid items={visibleCards(f.recipes, adult, true).slice(0, 8)} /> : <EmptyState title={t("아직 레시피가 없어요")} />}
          </Section>
          {f.drinks?.filter((d) => adult || !d.alcoholic).length ? (
            <Section title={t("이 달의 음료")} action={<TextButton label={t("음료 모두")} onPress={() => router.push("/drinks")} />}>
              {(f.drinks ?? [])
                .filter((d) => adult || !d.alcoholic)
                .map((d) => (
                  <Pressable
                    key={`${d.name}-${d.occasion}`}
                    disabled={!d.guideSlug}
                    onPress={() => d.guideSlug && router.push({ pathname: "/guides/[slug]", params: { slug: d.guideSlug } })}
                    accessibilityRole={d.guideSlug ? "button" : "text"}
                    accessibilityLabel={`${d.name}, ${d.occasion}${d.alcoholic ? `, ${t("술")}` : ""}`}
                    style={[styles.guide, glass(p)]}
                  >
                    <Ionicons name={d.alcoholic ? "wine-outline" : "cafe-outline"} size={22} color={p.text} />
                    <View style={{ flex: 1 }}>
                      <Text variant="bodyBold">{d.name}</Text>
                      <Text variant="caption" color={p.muted} numberOfLines={3}>
                        {d.occasion} · {d.description}
                      </Text>
                    </View>
                    {d.guideSlug ? <Ionicons name="chevron-forward" size={20} color={p.muted} /> : null}
                  </Pressable>
                ))}
              {!adult ? (
                <Text variant="caption" color={p.muted}>
                  {t("술은 성인 확인을 한 사람에게만 보여요.")}
                </Text>
              ) : null}
            </Section>
          ) : null}
          {f.guides.length ? (
            <Section title={t("함께 읽기")}>
              {f.guides.map((g) => (
                <Pressable
                  key={g.slug}
                  onPress={() => router.push({ pathname: "/guides/[slug]", params: { slug: g.slug } })}
                  accessibilityRole="button"
                  style={[styles.guide, glass(p)]}
                >
                  <View style={{ flex: 1 }}>
                    <Text variant="bodyBold">{g.title}</Text>
                    <Text variant="caption" color={p.muted} numberOfLines={2}>
                      {guideTypeLabel[g.type]} · {t("{n}분", { n: g.minutes })} · {g.summary}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={20} color={p.muted} />
                </Pressable>
              ))}
            </Section>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  monthRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  term: { borderWidth: 1, borderRadius: radius.card, padding: 16, gap: 6 },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  guide: { flexDirection: "row", alignItems: "center", gap: 8, borderWidth: 1, borderRadius: radius.small, padding: 12, minHeight: size.buttonH },
});

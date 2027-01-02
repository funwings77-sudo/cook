import { Pressable, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { CONTINENT_CODES, continentLabel, countryName, t, type Continent } from "@sotdam/shared";
import { flagEmoji } from "@/features/CountryRegionSheet";
import { api } from "@/lib/api";
import { dayLabel } from "@/lib/labels";
import { openLogin, useUser } from "@/lib/session";
import { useAsync } from "@/lib/useAsync";
import { PrimaryButton } from "@/ui/Button";
import { Cover } from "@/ui/Cover";
import { Screen } from "@/ui/Screen";
import { EmptyState, ErrorState, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { glass, usePalette } from "@/ui/theme";
import { GlassCard } from "@/ui/V5";
import { SectionHead, SoftBadge } from "@/ui/V6";

/** 세계 한 솥 여권: 만들고 사진을 남긴 나라에만 도장이 찍힌다. 나만 본다 */
export default function PassportScreen() {
  const p = usePalette();
  const user = useUser();
  const q = useAsync(() => api.puzzles.passport(), [user?.id], !!user);
  const d = q.data;
  const name = (c: string) => `${flagEmoji(c)} ${countryName[c] ?? c}`;
  return (
    <Screen back title={t("세계 한 솥 여권")} headline={{ soft: t("요리로 떠나는"), strong: t("세계 한 솥 여권") }} subtitle={t("요리를 끝내고 사진을 남기면 그 나라 도장이 찍혀요.")} onRefresh={user ? q.reload : undefined}>
      {!user ? (
        <EmptyState icon="key-outline" title={t("로그인하면 {what}", { what: t("만든 나라마다 도장을 모을 수 있어요") })} action={<PrimaryButton label={t("로그인하기")} onPress={() => openLogin()} />} />
      ) : q.loading && !d ? (
        <Skeleton height={280} />
      ) : q.error && !d ? (
        <ErrorState error={q.error} onRetry={q.reload} />
      ) : d ? (
        <>
          <GlassCard small>
            <Text variant="h2">{t("{total}개 나라 중 {n}개 나라를 요리했어요", { total: d.totalCountries, n: d.stamps.length })}</Text>
          </GlassCard>
          {d.stamps.length ? (
            <>
              <View style={styles.wrap}>
                {(Object.keys(CONTINENT_CODES) as Continent[]).map((k) => {
                  const n = d.stamps.filter((x) => CONTINENT_CODES[k].split(" ").includes(x.country)).length;
                  return n ? <SoftBadge key={k} label={`${continentLabel[k]} ${n}`} /> : null;
                })}
              </View>
              <View style={styles.wrap}>
                {d.stamps.map((s) => (
                  <Pressable key={s.country} onPress={() => router.push({ pathname: "/recipe/[id]", params: { id: String(s.recipeId) } })} accessibilityRole="button"
                    accessibilityLabel={`${countryName[s.country] ?? s.country}, ${s.recipeTitle}`} style={({ pressed }) => [styles.stamp, glass(p, pressed)]}>
                    <Cover uri={s.photoUrl ?? undefined} style={styles.photo} rounded={14} />
                    <Text variant="bodyBold">{name(s.country)}</Text>
                    <Text variant="caption" color={p.muted} numberOfLines={1}>{s.recipeTitle}{s.dishes > 1 ? ` · ${t("요리 {n}가지", { n: s.dishes })}` : ""}</Text>
                    <Text variant="caption" color={p.muted}>{dayLabel(s.firstAt)}</Text>
                  </Pressable>
                ))}
              </View>
            </>
          ) : (
            <EmptyState icon="earth-outline" title={t("아직 도장이 없어요")} body={t("첫 나라를 골라 만들어 봐요.")} action={<PrimaryButton label={t("나라 고르기")} onPress={() => router.navigate({ pathname: "/search", params: { mode: "country" } })} />} />
          )}
          {d.waiting.length ? (
            <View style={{ gap: 8 }}>
              <SectionHead title={t("사진만 있으면 도장이 찍혀요")} />
              <Text variant="body" color={p.muted}>{t("만들었지만 사진이 없는 나라예요. 다음에 만들 때 사진을 남겨 봐요.")}</Text>
              <View style={styles.wrap}>{d.waiting.map((c) => <SoftBadge key={c} label={name(c)} />)}</View>
            </View>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  stamp: { flexBasis: "47%", flexGrow: 1, maxWidth: "49%", borderRadius: 20, padding: 10, gap: 4 },
  photo: { width: "100%", aspectRatio: 1 },
});

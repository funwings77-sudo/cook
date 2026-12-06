import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { t } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useIsAdult, useUser } from "@/lib/session";
import { useAsync } from "@/lib/useAsync";
import { flavorLabel } from "@/lib/v4labels";
import { TextButton } from "@/ui/Button";
import { Chip } from "@/ui/Chip";
import { Screen } from "@/ui/Screen";
import { EmptyState, ErrorState, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { usePalette } from "@/ui/theme";
import { NavRow } from "@/ui/V4";

/** 음료: 음식과 어울리는 음료(술은 성인 확인한 사람만). */
export default function Drinks() {
  const p = usePalette();
  const user = useUser();
  const adult = useIsAdult();
  const res = useAsync(() => api.drinks.list(), [user?.id, adult]);
  const [only, setOnly] = useState<"ALL" | "SOFT" | "ALCOHOL">("ALL");
  const list = (res.data ?? []).filter((d) => (adult || !d.alcoholic) && (only === "ALL" || (only === "SOFT" ? !d.alcoholic : d.alcoholic)));
  return (
    <Screen back title={t("음료")} headline={{ soft: t("음식 맛에 맞춰"), strong: t("곁들일 음료") }} onRefresh={res.reload} refreshing={false}>
      {adult ? (
        <View style={styles.wrap}>
          <Chip label={t("모두")} selected={only === "ALL"} onPress={() => setOnly("ALL")} />
          <Chip label={t("무알코올")} selected={only === "SOFT"} onPress={() => setOnly("SOFT")} />
          <Chip label={t("술")} selected={only === "ALCOHOL"} onPress={() => setOnly("ALCOHOL")} />
        </View>
      ) : null}
      {res.loading && !res.data ? (
        <View style={{ gap: 8 }}>
          <Skeleton height={72} />
          <Skeleton height={72} />
        </View>
      ) : res.error ? (
        <ErrorState error={res.error} onRetry={res.reload} />
      ) : list.length ? (
        <View style={{ gap: 8 }}>
          {list.map((d) => (
            <NavRow
              key={d.slug}
              icon={d.alcoholic ? "wine-outline" : "cafe-outline"}
              label={d.name}
              sub={[d.alcoholic ? `${t("술")}${d.abvRange ? ` · ${d.abvRange}` : ""}` : t("무알코올"), t("{flavors}에 잘 맞아요", { flavors: d.flavors.slice(0, 3).map((f) => flavorLabel[f]).join("·") })].join(" · ")}
              onPress={() => router.push({ pathname: "/drinks/[slug]", params: { slug: d.slug } })}
            />
          ))}
        </View>
      ) : (
        <EmptyState icon="cafe-outline" title={t("보여 드릴 음료가 없어요")} />
      )}
      {!adult ? (
        <>
          <Text variant="caption" color={p.muted}>
            {t("술은 성인 확인을 한 사람에게만 보여요.")}
          </Text>
          {user ? <TextButton label={t("성인 확인하기")} onPress={() => router.push("/adult-verify")} /> : null}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});

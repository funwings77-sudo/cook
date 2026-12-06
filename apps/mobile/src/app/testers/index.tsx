import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { t, type TesterCampaign } from "@sotdam/shared";
import { api } from "@/lib/api";
import { dayLabel } from "@/lib/labels";
import { useIsAdult, useUser } from "@/lib/session";
import { useAsync } from "@/lib/useAsync";
import { testerAppStatusLabel, testerCampaignStatusLabel } from "@/lib/v4labels";
import { SecondaryButton } from "@/ui/Button";
import { Cover } from "@/ui/Cover";
import { Screen } from "@/ui/Screen";
import { EmptyState, ErrorState, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { glass, radius, usePalette } from "@/ui/theme";
import { StatusPill } from "@/ui/V4";
import { IconCircle } from "@/ui/V5";

/** 체험단: 브랜드가 상품을 보내 주고 리뷰를 받는 모집. */
export default function Testers() {
  const p = usePalette();
  const user = useUser();
  const adult = useIsAdult();
  const [page, setPage] = useState(0);
  const [items, setItems] = useState<TesterCampaign[]>([]);
  const res = useAsync(
    async () => {
      const r = await api.testers.list({ page });
      setItems((l) => (page === 0 ? r.items : [...l, ...r.items]));
      return r;
    },
    [page, user?.id],
  );
  const shown = items.filter((c) => !c.product.adultOnly || adult);
  return (
    <Screen
      back
      title={t("체험단")}
      headline={{ soft: t("먼저 써 보고"), strong: t("솔직하게 리뷰해요") }}
      right={user ? <IconCircle icon="gift-outline" label={t("내 체험단")} onPress={() => router.push("/testers/mine")} /> : undefined}
      onRefresh={() => (page === 0 ? res.reload() : setPage(0))}
      refreshing={false}
    >
      {res.loading && !items.length ? (
        <View style={{ gap: 10 }}>
          <Skeleton height={100} />
          <Skeleton height={100} />
        </View>
      ) : res.error && !items.length ? (
        <ErrorState error={res.error} onRetry={res.reload} />
      ) : shown.length ? (
        <View style={{ gap: 10 }}>
          {shown.map((c) => (
            <Pressable
              key={c.id}
              onPress={() => router.push({ pathname: "/testers/[id]", params: { id: String(c.id) } })}
              accessibilityRole="button"
              accessibilityLabel={`${c.title}, ${c.brand.displayName}, ${testerCampaignStatusLabel[c.status]}, ${t("{n}명 모집", { n: c.slots })}`}
              style={({ pressed }) => [styles.row, glass(p), { opacity: pressed ? 0.85 : 1 }]}
            >
              <Cover uri={c.product.imageUrl} style={styles.img} rounded={12} />
              <View style={{ flex: 1, gap: 3 }}>
                <View style={styles.pills}>
                  <StatusPill label={testerCampaignStatusLabel[c.status]} tone={c.status === "RECRUITING" ? "dark" : "plain"} />
                  {c.myApplication ? <StatusPill label={testerAppStatusLabel[c.myApplication.status]} tone="ok" /> : null}
                </View>
                <Text variant="bodyBold" numberOfLines={2}>
                  {c.title}
                </Text>
                <Text variant="caption" color={p.muted} numberOfLines={1}>
                  {c.brand.displayName} · {t("{n}명 모집", { n: c.slots })} · {t("지원 {n}명", { n: c.applicants })}
                </Text>
                <Text variant="caption" color={p.muted}>
                  {t("{date}까지 지원", { date: dayLabel(c.applyBy, false) })}
                </Text>
              </View>
            </Pressable>
          ))}
          {res.data && items.length < res.data.total ? <SecondaryButton label={t("더 보기")} onPress={() => setPage((n) => n + 1)} /> : null}
        </View>
      ) : (
        <EmptyState icon="gift-outline" title={t("모집 중인 체험단이 없어요")} body={t("새 체험단이 열리면 여기에 보여요.")} />
      )}
      <Text variant="caption" color={p.muted}>
        {t("체험단 리뷰에는 '체험단' 표시가 붙어요(무료로 받은 상품이라는 뜻).")}
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 12, borderWidth: 1, borderRadius: radius.card, padding: 12 },
  img: { width: 84, height: 84 },
  pills: { flexDirection: "row", flexWrap: "wrap", gap: 4 },
});

import { useCallback } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { t } from "@sotdam/shared";
import { api } from "@/lib/api";
import { dayLabel } from "@/lib/labels";
import { guestKey } from "@/lib/play";
import { useUser } from "@/lib/session";
import { useAsync } from "@/lib/useAsync";
import { Screen } from "@/ui/Screen";
import { EmptyState, ErrorState, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { glass, usePalette } from "@/ui/theme";

/** 지난 문제: 무료는 하루 1개, 구독은 모두 */
export default function PlayPast() {
  const p = usePalette();
  const user = useUser();
  const q = useAsync(async () => api.puzzles.past(await guestKey()), [user?.id]);
  const d = q.data;
  const { reload } = q;
  useFocusEffect(
    useCallback(() => {
      reload();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );
  return (
    <Screen back title={t("지난 문제")} headline={{ strong: t("놓친 문제를 풀어요") }} subtitle={!d ? undefined : d.unlimited ? t("구독 중이라 모두 풀 수 있어요.") : t("하루에 1개는 무료예요. 오늘 {n}개 남았어요.", { n: d.leftToday })}>
      {!d && q.error ? <ErrorState error={q.error} onRetry={q.reload} /> : !d ? <Skeleton height={320} radius={24} /> : !d.items.length ? <EmptyState icon="calendar-outline" title={t("아직 지난 문제가 없어요")} /> : (
        d.items.map((x) => (
          <Pressable key={x.date} disabled={!x.open} onPress={() => router.push({ pathname: "/play-pot", params: { past: x.date } })} accessibilityRole="button" accessibilityState={{ disabled: !x.open }}
            accessibilityHint={x.open ? undefined : t("내일 다시 열 수 있어요")} style={({ pressed }) => [styles.row, glass(p, pressed), !x.open && { opacity: 0.6 }]}>
            <View style={{ flex: 1 }}>
              <Text variant="bodyBold">{dayLabel(x.date)}</Text>
              {x.answer ? <Text variant="caption" color={p.muted}>{x.answer}</Text> : null}
            </View>
            <Text variant="bodyBold">{x.state === "WON" ? t("{n}점", { n: x.score }) : x.state === "LOST" ? t("0점") : x.state === "PLAYING" ? t("이어서 풀기") : x.open ? t("맞혀 보기") : "🔒"}</Text>
          </Pressable>
        ))
      )}
      {d && !d.unlimited && d.leftToday === 0 && d.items.some((x) => !x.open) ? <Text variant="body" center color={p.muted}>{t("내일 다시 1개를 풀 수 있어요.")}</Text> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 64, borderWidth: 1, borderRadius: 18, paddingHorizontal: 18, paddingVertical: 10 } });

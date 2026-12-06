import { Pressable, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { api } from "@/lib/api";
import { dayLabel } from "@/lib/labels";
import { useUser } from "@/lib/session";
import { useAsync } from "@/lib/useAsync";
import { SecondaryButton } from "@/ui/Button";
import { Screen } from "@/ui/Screen";
import { EmptyState, ErrorState, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { glass, radius, size, usePalette } from "@/ui/theme";
import { t } from "@sotdam/shared";

/** 내 수료 확인서. */
export default function Certificates() {
  const p = usePalette();
  const user = useUser();
  const res = useAsync(() => api.learning.myCertificates(), [user?.id], !!user);
  return (
    <Screen back title={t("수료 확인서")} headline={{ soft: t("끝까지 마친"), strong: t("클래스 기록") }} subtitle={t("클래스를 모두 마치면 받아요.")} onRefresh={res.reload} refreshing={false}>
      {res.loading && !res.data ? (
        <Skeleton height={80} />
      ) : res.error ? (
        <ErrorState error={res.error} onRetry={res.reload} />
      ) : res.data?.length ? (
        <View style={{ gap: 10 }}>
          {res.data.map((c) => (
            <Pressable
              key={c.code}
              onPress={() => router.push({ pathname: "/certificates/[code]", params: { code: c.code } })}
              accessibilityRole="button"
              style={[styles.row, glass(p)]}
            >
              <Ionicons name="ribbon-outline" size={24} color={p.text} />
              <View style={{ flex: 1 }}>
                <Text variant="bodyBold">{c.classTitle}</Text>
                <Text variant="caption" color={p.muted}>
                  {c.creatorName} · {dayLabel(c.issuedAt)}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={p.muted} />
            </Pressable>
          ))}
        </View>
      ) : (
        <EmptyState icon="ribbon-outline" title={t("아직 받은 확인서가 없어요")} body={t("클래스의 강의를 모두 보고 과제를 통과하면 받을 수 있어요.")} action={<SecondaryButton label={t("클래스 보기")} onPress={() => router.push("/classes")} />} />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: "row", alignItems: "center", gap: 12, borderWidth: 1, borderRadius: radius.card, padding: 14, minHeight: size.buttonH } });

import { useEffect, useRef } from "react";
import { AccessibilityInfo, Animated, StyleSheet, View } from "react-native";
import { Ionicons } from "@/ui/Icon";
import { t, tk } from "@sotdam/shared";
import { useOnline } from "@/lib/network";
import { errorKind, errorMessage } from "@/lib/api";
import { SecondaryButton } from "./Button";
import { Text } from "./Text";
import { r5, radius, usePalette } from "./theme";

export const OFFLINE_TEXT = tk("인터넷이 끊겼어요. 저장한 레시피는 그대로 볼 수 있어요");

export function OfflineBanner() {
  const online = useOnline();
  const p = usePalette();
  useEffect(() => {
    if (!online) AccessibilityInfo.announceForAccessibility(t(OFFLINE_TEXT));
  }, [online]);
  if (online) return null;
  return (
    <View style={[styles.banner, { backgroundColor: p.accentSoft }]} accessibilityRole="alert">
      <Ionicons name="cloud-offline-outline" size={18} color={p.text} />
      <Text variant="caption" color={p.text} style={{ flex: 1 }}>
        {t(OFFLINE_TEXT)}
      </Text>
    </View>
  );
}

/** 스켈레톤: 은은하게 깜빡이는 돌 색 블록. */
export function Skeleton({ height, width, radius: r = radius.card }: { height: number; width?: number | `${number}%`; radius?: number }) {
  const p = usePalette();
  const v = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    let loop: Animated.CompositeAnimation | undefined;
    AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (reduce) return;
      loop = Animated.loop(
        Animated.sequence([
          Animated.timing(v, { toValue: 1, duration: 700, useNativeDriver: true }),
          Animated.timing(v, { toValue: 0.5, duration: 700, useNativeDriver: true }),
        ]),
      );
      loop.start();
    });
    return () => loop?.stop();
  }, [v]);
  return <Animated.View accessibilityLabel={t("불러오는 중")} style={{ height, width: width ?? "100%", borderRadius: r, backgroundColor: p.surface2, opacity: v }} />;
}

export function CardGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <View style={styles.grid}>
      {Array.from({ length: count }).map((_, i) => (
        <View key={i} style={styles.cell}>
          <Skeleton height={210} radius={r5.card} />
          <Skeleton height={18} width="80%" radius={8} />
        </View>
      ))}
    </View>
  );
}

export function ErrorState({ error, onRetry, compact }: { error: unknown; onRetry?: () => void; compact?: boolean }) {
  const p = usePalette();
  const offline = errorKind(error) === "offline";
  return (
    <View style={[styles.box, { backgroundColor: p.surface }, compact && { paddingVertical: 18 }]}>
      <View style={styles.round}><Ionicons name={offline ? "cloud-offline-outline" : "alert-circle-outline"} size={28} color={p.text} /></View>
      <Text variant="bodyBold" center>
        {offline ? t("연결이 잠시 안 돼요") : t("불러오지 못했어요")}
      </Text>
      <Text variant="body" color={p.muted} center>
        {errorMessage(error)}
      </Text>
      {onRetry ? <SecondaryButton label={t("다시 해 보기")} icon="refresh" onPress={onRetry} /> : null}
    </View>
  );
}

export function EmptyState({ icon = "leaf-outline", title, body, action }: { icon?: keyof typeof Ionicons.glyphMap; title: string; body?: string; action?: React.ReactNode }) {
  const p = usePalette();
  return (
    <View style={[styles.box, { backgroundColor: p.surface }]}>
      <View style={styles.round}><Ionicons name={icon} size={28} color={p.text} /></View>
      <Text variant="bodyBold" center>
        {title}
      </Text>
      {body ? (
        <Text variant="body" color={p.muted} center>
          {body}
        </Text>
      ) : null}
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 18, paddingVertical: 10, marginHorizontal: 12, marginBottom: 6, borderRadius: r5.small },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  cell: { width: "48%", gap: 8 },
  round: { width: 68, height: 68, borderRadius: 34, backgroundColor: "#ffffff", alignItems: "center", justifyContent: "center", marginBottom: 6 },
  box: { borderRadius: 22, paddingVertical: 32, paddingHorizontal: 24, alignItems: "center", gap: 8 },
});

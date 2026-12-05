import { type ReactNode } from "react";
import { RefreshControl, ScrollView, StyleSheet, View, type ScrollViewProps } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router } from "expo-router";
import { IconButton } from "./Button";
import { Text } from "./Text";
import { space, usePalette } from "./theme";
import { OfflineBanner } from "./States";

/** 탭 막대에 가리지 않도록 아래 여백. */
export const TAB_BAR_SPACE = 112;

type Props = {
  title?: string;
  subtitle?: string;
  back?: boolean;
  right?: ReactNode;
  children: ReactNode;
  tabs?: boolean;
  scroll?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  footer?: ReactNode;
  contentStyle?: ScrollViewProps["contentContainerStyle"];
};

/** 기본 화면 틀: 안전 영역 + 큰 제목(iOS 큰 제목 느낌) + 오프라인 배너. */
export function Screen({ title, subtitle, back, right, children, tabs, scroll = true, refreshing, onRefresh, footer, contentStyle }: Props) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const header = (
    <View style={styles.header}>
      {back || right ? (
        <View style={styles.topRow}>
          {back ? <IconButton icon="chevron-back" label="이전" onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} /> : <View />}
          {right}
        </View>
      ) : null}
      {title ? (
        <Text variant="serif" accessibilityRole="header">
          {title}
        </Text>
      ) : null}
      {subtitle ? (
        <Text variant="body" color={p.muted}>
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
  return (
    <View style={[styles.root, { backgroundColor: p.bg, paddingTop: insets.top }]}>
      <OfflineBanner />
      {scroll ? (
        <ScrollView
          contentInsetAdjustmentBehavior="never"
          contentContainerStyle={[
            styles.content,
            { paddingBottom: (tabs ? TAB_BAR_SPACE : 32) + (footer ? 80 : 0) + insets.bottom },
            contentStyle,
          ]}
          refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} /> : undefined}
          keyboardShouldPersistTaps="handled"
        >
          {header}
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.content, { flex: 1 }]}>
          {header}
          {children}
        </View>
      )}
      {footer ? <View style={[styles.footer, { paddingBottom: insets.bottom + 12, backgroundColor: p.bg }]}>{footer}</View> : null}
    </View>
  );
}

export function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <Text variant="h2" accessibilityRole="header" style={{ flex: 1 }}>
          {title}
        </Text>
        {action}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { paddingHorizontal: space.screenX, gap: 20 },
  header: { gap: 4, paddingTop: 8 },
  topRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 },
  footer: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: space.screenX, paddingTop: 10 },
  section: { gap: space.block, marginTop: 16 },
  sectionHead: { flexDirection: "row", alignItems: "center", gap: 8 },
});

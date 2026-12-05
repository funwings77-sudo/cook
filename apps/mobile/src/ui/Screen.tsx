import { type ReactNode } from "react";
import { RefreshControl, ScrollView, StyleSheet, View, type ScrollViewProps } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "./Text";
import { skyBg, space, usePalette } from "./theme";
import { OfflineBanner } from "./States";
import { Headline, TopBar } from "./V5";

/** 탭 막대에 가리지 않도록 아래 여백(막대 64 + 떠 있는 16 + 여유). */
export const TAB_BAR_SPACE = 112;

type Props = {
  /** 큰 제목(두 톤 제목의 굵은 줄). headline을 주면 그쪽이 우선. */
  title?: string;
  subtitle?: string;
  /** v5 두 톤 제목 */
  headline?: { soft?: string; strong: string };
  /** 상단 막대 가운데 화면 이름 */
  topTitle?: string;
  /** 상단 막대 전체를 직접 넣을 때(홈의 프로필 막대 등) */
  topBar?: ReactNode;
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

/** 기본 화면 틀(v5): 하늘빛 그라데이션 + 안전 영역 + 상단 막대 + 두 톤 제목 + 오프라인 배너. */
export function Screen({ title, subtitle, headline, topTitle, topBar, back, right, children, tabs, scroll = true, refreshing, onRefresh, footer, contentStyle }: Props) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const head = headline ?? (title ? { strong: title } : undefined);
  const header = (
    <View style={styles.header}>
      {topBar ?? (back || right || topTitle ? <TopBar back={back} title={topTitle} right={right} /> : null)}
      {head ? <Headline soft={head.soft} strong={head.strong} style={{ marginTop: 4 }} /> : null}
      {subtitle ? (
        <Text variant="body" color={p.muted}>
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
  return (
    <View style={[styles.root, skyBg(p), { paddingTop: insets.top }]}>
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
      {footer ? <View style={[styles.footer, { paddingBottom: insets.bottom + 16 }]}>{footer}</View> : null}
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
  content: { paddingHorizontal: space.screenX, gap: 18 },
  header: { gap: 6, paddingTop: 4 },
  footer: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: space.screenX, paddingTop: 10 },
  section: { gap: space.block, marginTop: 10 },
  sectionHead: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 32 },
});

import { type ReactNode } from "react";
import { RefreshControl, ScrollView, StyleSheet, View, type ScrollViewProps } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "./Text";
import { useScrollTop } from "./ScrollTop";
import { skyBg, space, usePalette } from "./theme";
import { OfflineBanner } from "./States";
import { Headline, TopBar } from "./V5";

/** 탭 막대에 가리지 않도록 아래 여백(막대 76 + 여유). */
export const TAB_BAR_SPACE = 100;

type HeaderProps = {
  /**
   * 화면 이름. back이 있으면 상단 막대 가운데 이름(topTitle 기본값)이 되고,
   * back 없이 headline도 없으면 큰 제목(두 톤 제목의 굵은 줄)이 된다.
   */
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
};

type Props = HeaderProps & {
  children: ReactNode;
  tabs?: boolean;
  scroll?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  footer?: ReactNode;
  contentStyle?: ScrollViewProps["contentContainerStyle"];
  /** 상태 막대 뒤 바탕색(홈 머리의 크림색) */
  topColor?: string;
};

/**
 * v6 화면 머리(DESIGN.md 11.4): 상단 막대(원형 뒤로 + 세리프 화면 이름 · 오른쪽 원형 버튼) → 세리프 큰 제목 → 설명.
 * FlashList 화면은 ListHeaderComponent에 이걸 직접 넣는다.
 */
export function ScreenHeader({ title, subtitle, headline, topTitle, topBar, back, right }: HeaderProps) {
  const p = usePalette();
  const top = topTitle ?? (back ? title : undefined);
  const head = headline ?? (title && !back ? { strong: title } : undefined);
  return (
    <View style={styles.header}>
      {topBar ?? (back || right || top ? <TopBar back={back} title={top} right={right} /> : null)}
      {head ? <Headline soft={head.soft} strong={head.strong} style={{ marginTop: 4 }} /> : null}
      {subtitle ? (
        <Text variant="caption" color={p.muted}>
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
}

/** 기본 화면 틀(v6): 어두운 식탁 바탕(위쪽 은은한 빛) + 안전 영역 + 상단 막대 + 세리프 제목 + 오프라인 배너. */
export function Screen({ title, subtitle, headline, topTitle, topBar, back, right, children, tabs, scroll = true, refreshing, onRefresh, footer, contentStyle, topColor }: Props) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const top = useScrollTop();
  const header = <ScreenHeader title={title} subtitle={subtitle} headline={headline} topTitle={topTitle} topBar={topBar} back={back} right={right} />;
  return (
    <View style={[styles.root, skyBg(p), { paddingTop: insets.top }, topColor ? { backgroundColor: topColor } : null]}>
      <OfflineBanner />
      {scroll ? (
        <ScrollView
          ref={top.ref}
          {...top.scrollProps}
          contentInsetAdjustmentBehavior="never"
          style={topColor ? { backgroundColor: p.bg } : undefined}
          contentContainerStyle={[
            styles.content,
            { paddingBottom: (tabs ? TAB_BAR_SPACE : 32) + (footer ? 80 : 0) + insets.bottom },
            contentStyle,
          ]}
          refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={p.gold} colors={[p.gold]} progressBackgroundColor={p.surface} /> : undefined}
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
      {footer ? <View style={[styles.footer, { paddingBottom: insets.bottom + 12, backgroundColor: p.bg, borderTopWidth: 1, borderTopColor: p.line }]}>{footer}</View> : null}
      {scroll ? top.button((tabs ? TAB_BAR_SPACE - 16 : 20) + (footer ? 76 : 0) + insets.bottom) : null}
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
  header: { gap: 4, paddingTop: 6 },
  footer: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: space.screenX, paddingTop: 10 },
  section: { gap: 10, marginTop: 8 },
  sectionHead: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 36 },
});

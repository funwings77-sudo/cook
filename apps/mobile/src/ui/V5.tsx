import { memo, type ReactNode } from "react";
import { Pressable, StyleSheet, TextInput, View, type StyleProp, type ViewStyle } from "react-native";
import { router } from "expo-router";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { t } from "@sotdam/shared";
import { Text } from "./Text";
import { fonts, glass, onPhoto, r5, scrimCircle, size, press, usePalette } from "./theme";

/** 화면 공통 부품 — v6 스타일(DESIGN.md 11.4): 원형 아이콘 버튼 · 상단 막대 · 세리프 제목 · 검색 알약 · 시간 알약 · 면 카드. */

type IconName = keyof typeof Ionicons.glyphMap;

/** 원형 아이콘 버튼: 보이는 크기 44(surface) + 여백으로 터치 48. scrim=사진 위 반투명 검정, accent=saffron. */
export const IconCircle = memo(function IconCircle({
  icon,
  label,
  onPress,
  dot,
  badge,
  tone = "glass",
  color: fgOverride,
  size: d = r5.circle,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  dot?: boolean;
  /** 개수 배지(장바구니 등). 0이면 숨김. */
  badge?: number;
  tone?: "glass" | "white" | "ink" | "scrim" | "accent";
  color?: string;
  size?: number;
}) {
  const p = usePalette();
  const bg: ViewStyle =
    tone === "white"
      ? { backgroundColor: p.glassStrong }
      : tone === "ink"
        ? { backgroundColor: p.primaryBg }
        : tone === "accent"
          ? { backgroundColor: p.accent }
          : tone === "scrim"
            ? { backgroundColor: scrimCircle, borderWidth: 1, borderColor: "rgba(255,255,255,0.14)" }
            : glass(p);
  const fg = fgOverride ?? (tone === "ink" ? p.primaryText : tone === "accent" ? p.onAccent : tone === "scrim" ? "#ffffff" : p.text);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={badge ? t("{label} {n}개", { label, n: badge }) : dot ? t("{label}, 새 소식 있음", { label }) : label}
      onPress={onPress}
      hitSlop={d < size.touchMin ? (size.touchMin - d) / 2 : undefined}
      style={({ pressed }) => [styles.circle, { width: d, height: d, borderRadius: d / 2 }, bg, press(pressed, "icon")]}
    >
      <Ionicons name={icon} size={Math.round(d * 0.46)} color={fg} />
      {dot && !badge ? <View style={[styles.dot, { backgroundColor: p.accent, borderColor: p.surface }]} /> : null}
      {badge ? (
        <View style={[styles.badge, { backgroundColor: p.accent, borderColor: p.bg }]} importantForAccessibility="no">
          <Text variant="caption" color={p.onSage} style={styles.badgeText}>
            {badge > 99 ? "99+" : badge}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
});

export const goBack = () => (router.canGoBack() ? router.back() : router.replace("/"));

/** 시간대 인사: 아침·점심·저녁·밤. */
export function timeGreeting(d = new Date()) {
  const h = d.getHours();
  if (h >= 5 && h < 11) return t("좋은 아침이에요,");
  if (h >= 11 && h < 17) return t("좋은 오후예요,");
  if (h >= 17 && h < 22) return t("좋은 저녁이에요,");
  return t("편안한 밤이에요,");
}

/**
 * 상단 막대(v6): 홈은 프로필 원(40) + 시간대 인사 + 이름 굵게, 그 밖은 원형 뒤로 + 세리프 화면 이름.
 * 오른쪽은 원형 버튼 1~2개. 배경 투명.
 */
export function TopBar({
  back,
  profile,
  title,
  right,
}: {
  back?: boolean | (() => void);
  profile?: { name: string; avatarUrl?: string | null; onPress?: () => void };
  title?: string;
  right?: ReactNode;
}) {
  const p = usePalette();
  const onBack = typeof back === "function" ? back : goBack;
  const hello = timeGreeting();
  return (
    <View style={styles.bar}>
      <View style={[styles.side, { flex: 1 }]}>
        {back ? <IconCircle icon="chevron-back" label={t("이전")} onPress={onBack} /> : null}
        {title ? (
          <Text variant="topTitle" accessibilityRole="header" numberOfLines={1} style={styles.title}>
            {title}
          </Text>
        ) : null}
        {profile ? (
          <Pressable
            onPress={profile.onPress}
            disabled={!profile.onPress}
            accessibilityRole={profile.onPress ? "button" : undefined}
            accessibilityLabel={`${hello} ${profile.name}`}
            style={styles.profile}
          >
            <View style={[styles.avatar, glass(p, true)]}>
              {profile.avatarUrl ? (
                <Image source={{ uri: profile.avatarUrl }} style={StyleSheet.absoluteFill} contentFit="cover" accessibilityIgnoresInvertColors />
              ) : (
                <Ionicons name="person" size={20} color={p.muted} />
              )}
            </View>
            <View style={{ flexShrink: 1 }}>
              <Text variant="caption" color={p.muted} numberOfLines={1}>
                {hello}
              </Text>
              <Text variant="bodyBold" numberOfLines={1} style={{ fontSize: 17 }}>
                {profile.name}
              </Text>
            </View>
          </Pressable>
        ) : null}
      </View>
      {right ? <View style={[styles.side, { justifyContent: "flex-end" }]}>{right}</View> : null}
    </View>
  );
}

/** 큰 제목(v6): 옅은 한 줄(작게) + 세리프 굵은 제목. */
export function Headline({ soft, strong, style }: { soft?: string; strong: string; style?: StyleProp<ViewStyle> }) {
  const p = usePalette();
  return (
    <View style={style} accessible accessibilityRole="header" accessibilityLabel={soft ? `${soft} ${strong}` : strong}>
      {soft ? (
        <Text variant="displaySoft" color={p.gold} style={{ marginBottom: 8 }}>
          {soft}
        </Text>
      ) : null}
      <Text variant="display">{strong}</Text>
    </View>
  );
}

/**
 * 검색 알약(v6, 높이 52, surface): 돋보기 + 안내 문구, 오른쪽에 saffron "✦ 추천" 알약(onSuggest가 있을 때).
 * onChangeText가 있으면 입력칸(오른쪽 saffron 원형 찾기 버튼), 없으면 누르면 onPress.
 */
export function SearchPill({
  placeholder,
  onPress,
  value,
  onChangeText,
  onSubmit,
  autoFocus,
  inputLabel,
  onSuggest,
  suggestLabel = t("추천"),
  onFilter,
  filterOn,
}: {
  placeholder: string;
  onPress?: () => void;
  value?: string;
  onChangeText?: (t: string) => void;
  onSubmit?: () => void;
  autoFocus?: boolean;
  inputLabel?: string;
  onSuggest?: () => void;
  suggestLabel?: string;
  /** 오른쪽 깔때기(거르기) 아이콘(v6.1) */
  onFilter?: () => void;
  filterOn?: boolean;
}) {
  const p = usePalette();
  const icon = <Ionicons name="search" size={20} color={p.muted} />;
  const filter = onFilter ? (
    <Pressable
      onPress={onFilter}
      accessibilityRole="button"
      accessibilityLabel={filterOn ? t("거르기 닫기") : t("거르기")}
      accessibilityState={{ expanded: !!filterOn }}
      style={({ pressed }) => [styles.searchBtn, filterOn && { backgroundColor: p.accentSoft }, press(pressed, "icon")]}
    >
      <Ionicons name={filterOn ? "funnel" : "funnel-outline"} size={19} color={filterOn ? p.gold : p.text} />
    </Pressable>
  ) : null;
  const suggest = onSuggest ? (
    <Pressable
      onPress={onSuggest}
      accessibilityRole="button"
      accessibilityLabel={`AI ${suggestLabel}`}
      hitSlop={4}
      style={({ pressed }) => [styles.suggest, { backgroundColor: p.accent }, press(pressed, "md", 0.8)]}
    >
      <Text variant="bodyBold" color={p.onAccent} style={{ fontSize: 15 }}>
        ✦ {suggestLabel}
      </Text>
    </Pressable>
  ) : null;
  if (onChangeText) {
    return (
      <View style={[styles.search, { backgroundColor: p.surface }]}>
        {icon}
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={p.muted}
          returnKeyType="search"
          onSubmitEditing={onSubmit}
          autoFocus={autoFocus}
          accessibilityLabel={inputLabel ?? placeholder}
          selectionColor={p.gold}
          style={[styles.searchInput, { color: p.text }]}
        />
        {filter ?? suggest ?? (
          <Pressable
            onPress={onSubmit ?? onPress}
            accessibilityRole="button"
            accessibilityLabel={t("찾기")}
            style={({ pressed }) => [styles.searchBtn, { backgroundColor: p.accent }, press(pressed, "icon", 0.8)]}
          >
            <Ionicons name="arrow-forward" size={20} color={p.onAccent} />
          </Pressable>
        )}
      </View>
    );
  }
  return (
    <View style={[styles.search, { backgroundColor: p.surface }]}>
      <Pressable onPress={onPress} accessibilityRole="search" accessibilityLabel={inputLabel ?? placeholder} style={({ pressed }) => [styles.searchPress, press(pressed, "card", 0.8)]}>
        {icon}
        <Text variant="body" color={p.muted} numberOfLines={1} style={{ flex: 1 }}>
          {placeholder}
        </Text>
      </Pressable>
      {filter ?? suggest}
    </View>
  );
}

/** 시간·별점 알약. sage=사진 위 시간(어두운 반투명 + 시계), white=별점·저장 수(surface2), glass=작은 정보 알약, accent=saffron. */
export function TimePill({ label, icon = "time-outline", tone = "sage", small }: { label: string; icon?: IconName | null; tone?: "sage" | "white" | "glass" | "accent"; small?: boolean }) {
  const p = usePalette();
  const bg: ViewStyle =
    tone === "sage"
      ? { backgroundColor: scrimCircle, borderWidth: 1, borderColor: onPhoto.line }
      : tone === "white"
        ? { backgroundColor: p.glassStrong }
        : tone === "accent"
          ? { backgroundColor: p.accent }
          : glass(p);
  const fg = tone === "sage" ? onPhoto.text : tone === "accent" ? p.onAccent : p.text;
  return (
    <View style={[styles.pill, small && styles.pillSmall, bg]}>
      {icon ? <Ionicons name={icon} size={small ? 13 : 15} color={tone === "white" && icon.startsWith("star") ? p.gold : fg} /> : null}
      <Text variant="caption" color={fg} style={{ fontFamily: fonts.bold }} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

/** 면 카드(v6 surface, 모서리 28, 작은 카드 22). */
export function GlassCard({ children, small, strong, style }: { children: ReactNode; small?: boolean; strong?: boolean; style?: StyleProp<ViewStyle> }) {
  const p = usePalette();
  return <View style={[{ borderRadius: small ? r5.small : r5.card, padding: small ? 14 : 18, gap: 10 }, glass(p, strong), style]}>{children}</View>;
}

/** 카드 안 줄 목록 한 줄(높이 56 이상, 구분선 line). */
export function ListRow({
  icon,
  label,
  sub,
  onPress,
  right,
  last,
}: {
  icon?: IconName;
  label: string;
  sub?: string;
  onPress?: () => void;
  right?: ReactNode;
  last?: boolean;
}) {
  const p = usePalette();
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={sub ? `${label}, ${sub}` : label}
      style={({ pressed }) => [styles.row, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: p.divider }, press(pressed, "card", 0.7)]}
    >
      {icon ? (
        <View style={[styles.rowIcon, { backgroundColor: p.glassStrong }]}>
          <Ionicons name={icon} size={20} color={p.text} />
        </View>
      ) : null}
      <View style={{ flex: 1 }}>
        <Text variant="bodyBold" numberOfLines={1}>
          {label}
        </Text>
        {sub ? (
          <Text variant="caption" color={p.muted} numberOfLines={2}>
            {sub}
          </Text>
        ) : null}
      </View>
      {right ?? (onPress ? <Ionicons name="chevron-forward" size={18} color={p.muted} /> : null)}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  circle: { alignItems: "center", justifyContent: "center" },
  badge: { position: "absolute", top: -2, right: -4, minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 5, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  badgeText: { fontFamily: fonts.bold, fontSize: 12, lineHeight: 15 },
  dot: { position: "absolute", top: 9, right: 10, width: 10, height: 10, borderRadius: 5, borderWidth: 2 },
  bar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 56, gap: 8 },
  side: { flexDirection: "row", alignItems: "center", gap: 10, flexShrink: 1 },
  title: { flexShrink: 1 },
  profile: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: size.touchMin, flexShrink: 1 },
  avatar: { width: 40, height: 40, borderRadius: 20, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  search: { height: 56, borderRadius: r5.pill, flexDirection: "row", alignItems: "center", gap: 10, paddingLeft: 18, paddingRight: 4 },
  searchPress: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10, alignSelf: "stretch" },
  searchInput: { flex: 1, fontFamily: fonts.regular, fontSize: 16, height: 48 },
  searchBtn: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  suggest: { height: 44, borderRadius: r5.pill, paddingHorizontal: 16, alignItems: "center", justifyContent: "center", minWidth: 48 },
  pill: { flexDirection: "row", alignItems: "center", gap: 5, borderRadius: r5.pill, paddingHorizontal: 12, paddingVertical: 7, alignSelf: "flex-start" },
  pillSmall: { paddingHorizontal: 9, paddingVertical: 3 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, paddingVertical: 8 },
  rowIcon: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
});

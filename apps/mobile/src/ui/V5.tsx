import { memo, type ReactNode } from "react";
import { Pressable, StyleSheet, TextInput, View, type StyleProp, type ViewStyle } from "react-native";
import { router } from "expo-router";
import { Image } from "expo-image";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { Text } from "./Text";
import { fonts, glass, r5, size, softShadow, usePalette } from "./theme";

/** v5 부품(DESIGN.md 10.4): 원형 아이콘 버튼 · 상단 막대 · 두 톤 제목 · 검색 알약 · 시간 알약 · 유리 카드. */

type IconName = keyof typeof Ionicons.glyphMap;

/** 원형 아이콘 버튼: 48px 유리 원, 아이콘 22px. dot=새 소식 점. */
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
  tone?: "glass" | "white" | "ink";
  color?: string;
  size?: number;
}) {
  const p = usePalette();
  const bg: ViewStyle =
    tone === "white" ? { backgroundColor: p.dark ? p.glassStrong : "#ffffff" } : tone === "ink" ? { backgroundColor: p.primaryBg } : glass(p);
  const fg = fgOverride ?? (tone === "ink" ? p.primaryText : p.text);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={badge ? `${label} ${badge}개` : dot ? `${label}, 새 소식 있음` : label}
      onPress={onPress}
      hitSlop={d < size.touchMin ? (size.touchMin - d) / 2 : undefined}
      style={({ pressed }) => [styles.circle, { width: d, height: d, borderRadius: d / 2 }, bg, { opacity: pressed ? 0.7 : 1 }]}
    >
      <Ionicons name={icon} size={Math.round(d * 0.46)} color={fg} />
      {dot && !badge ? <View style={[styles.dot, { backgroundColor: p.sage, borderColor: p.dark ? p.glassStrong : "#ffffff" }]} /> : null}
      {badge ? (
        <View style={[styles.badge, { backgroundColor: p.sage, borderColor: p.dark ? p.glassStrong : "#ffffff" }]} importantForAccessibility="no">
          <Text variant="caption" color={p.onSage} style={styles.badgeText}>
            {badge > 99 ? "99+" : badge}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
});

export const goBack = () => (router.canGoBack() ? router.back() : router.replace("/"));

/**
 * 상단 막대: 왼쪽 원형 뒤로(또는 홈의 프로필 원 + "안녕하세요," + 이름), 가운데 화면 이름, 오른쪽 원형 버튼 1~2개. 배경 투명.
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
  return (
    <View style={styles.bar}>
      {title ? (
        <View style={styles.titleWrap} pointerEvents="none">
          <Text variant="topTitle" accessibilityRole="header" numberOfLines={1} style={styles.title}>
            {title}
          </Text>
        </View>
      ) : null}
      <View style={styles.side}>
        {back ? <IconCircle icon="chevron-back" label="이전" onPress={onBack} /> : null}
        {profile ? (
          <Pressable
            onPress={profile.onPress}
            disabled={!profile.onPress}
            accessibilityRole={profile.onPress ? "button" : undefined}
            accessibilityLabel={`안녕하세요, ${profile.name}`}
            style={styles.profile}
          >
            <View style={[styles.avatar, glass(p, true)]}>
              {profile.avatarUrl ? (
                <Image source={{ uri: profile.avatarUrl }} style={StyleSheet.absoluteFill} contentFit="cover" accessibilityIgnoresInvertColors />
              ) : (
                <Ionicons name="person" size={22} color={p.muted} />
              )}
            </View>
            <View style={{ flexShrink: 1 }}>
              <Text variant="caption" color={p.muted} numberOfLines={1}>
                안녕하세요,
              </Text>
              <Text variant="bodyBold" numberOfLines={1}>
                {profile.name}
              </Text>
            </View>
          </Pressable>
        ) : null}
      </View>
      <View style={[styles.side, { justifyContent: "flex-end" }]}>{right}</View>
    </View>
  );
}

/** 두 톤 큰 제목: 첫 줄 muted·보통 굵기, 둘째 줄 ink·아주 굵게. */
export function Headline({ soft, strong, style }: { soft?: string; strong: string; style?: StyleProp<ViewStyle> }) {
  const p = usePalette();
  return (
    <View style={style} accessible accessibilityRole="header" accessibilityLabel={soft ? `${soft} ${strong}` : strong}>
      {soft ? (
        <Text variant="displaySoft" color={p.muted}>
          {soft}
        </Text>
      ) : null}
      <Text variant="display">{strong}</Text>
    </View>
  );
}

/**
 * 검색 알약(높이 56, 유리): 왼쪽 냄비 아이콘 + 안내 문구, 오른쪽 안쪽 흰 원형 돋보기.
 * onChangeText가 있으면 입력칸, 없으면 누르면 onPress(찾기 화면으로 이동 등).
 */
export function SearchPill({
  placeholder,
  onPress,
  value,
  onChangeText,
  onSubmit,
  autoFocus,
  inputLabel,
}: {
  placeholder: string;
  onPress?: () => void;
  value?: string;
  onChangeText?: (t: string) => void;
  onSubmit?: () => void;
  autoFocus?: boolean;
  inputLabel?: string;
}) {
  const p = usePalette();
  const pot = <MaterialCommunityIcons name="pot-steam-outline" size={22} color={p.text} />;
  const searchBtn = (
    <Pressable
      onPress={onSubmit ?? onPress}
      accessibilityRole="button"
      accessibilityLabel="찾기"
      style={({ pressed }) => [styles.searchBtn, { backgroundColor: p.dark ? p.glassStrong : "#ffffff", opacity: pressed ? 0.7 : 1 }]}
    >
      <Ionicons name="search" size={20} color={p.text} />
    </Pressable>
  );
  if (onChangeText) {
    return (
      <View style={[styles.search, glass(p)]}>
        {pot}
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={p.muted}
          returnKeyType="search"
          onSubmitEditing={onSubmit}
          autoFocus={autoFocus}
          accessibilityLabel={inputLabel ?? placeholder}
          style={[styles.searchInput, { color: p.text }]}
        />
        {searchBtn}
      </View>
    );
  }
  return (
    <Pressable onPress={onPress} accessibilityRole="search" accessibilityLabel={inputLabel ?? placeholder} style={({ pressed }) => [styles.search, glass(p), { opacity: pressed ? 0.85 : 1 }]}>
      {pot}
      <Text variant="body" color={p.muted} numberOfLines={1} style={{ flex: 1 }}>
        {placeholder}
      </Text>
      <View style={[styles.searchBtn, { backgroundColor: p.dark ? p.glassStrong : "#ffffff" }]} importantForAccessibility="no">
        <Ionicons name="search" size={20} color={p.text} />
      </View>
    </Pressable>
  );
}

/** 시간·별점 알약. sage=시간 배지, white=별점·저장 수, glass=작은 정보 알약. */
export function TimePill({ label, icon = "time-outline", tone = "sage", small }: { label: string; icon?: IconName | null; tone?: "sage" | "white" | "glass"; small?: boolean }) {
  const p = usePalette();
  const bg: ViewStyle =
    tone === "sage" ? { backgroundColor: p.sage } : tone === "white" ? { backgroundColor: p.dark ? p.glassStrong : "#ffffff" } : glass(p);
  const fg = tone === "sage" ? p.onSage : p.text;
  return (
    <View style={[styles.pill, small && styles.pillSmall, bg]}>
      {icon ? <Ionicons name={icon} size={small ? 13 : 15} color={fg} /> : null}
      <Text variant="caption" color={fg} style={{ fontFamily: fonts.bold }} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

/** 유리 카드(모서리 28, 작은 카드는 22). */
export function GlassCard({ children, small, strong, style }: { children: ReactNode; small?: boolean; strong?: boolean; style?: StyleProp<ViewStyle> }) {
  const p = usePalette();
  return <View style={[{ borderRadius: small ? r5.small : r5.card, padding: small ? 14 : 18, gap: 10 }, glass(p, strong), softShadow, style]}>{children}</View>;
}

/** 유리 카드 안 줄 목록 한 줄(높이 56 이상). */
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
      style={({ pressed }) => [styles.row, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: p.divider }, { opacity: pressed ? 0.7 : 1 }]}
    >
      {icon ? (
        <View style={[styles.rowIcon, { backgroundColor: p.dark ? p.glassStrong : "#ffffff" }]}>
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
  badgeText: { fontFamily: fonts.bold, fontSize: 11, lineHeight: 14 },
  dot: { position: "absolute", top: 10, right: 11, width: 10, height: 10, borderRadius: 5, borderWidth: 2 },
  bar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 56, gap: 8 },
  side: { flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 1, zIndex: 1 },
  titleWrap: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center", paddingHorizontal: 112 },
  title: { textAlign: "center" },
  profile: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: size.touchMin, flexShrink: 1 },
  avatar: { width: 48, height: 48, borderRadius: 24, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  search: { height: 56, borderRadius: r5.pill, flexDirection: "row", alignItems: "center", gap: 10, paddingLeft: 20, paddingRight: 4, ...softShadow },
  searchInput: { flex: 1, fontFamily: fonts.regular, fontSize: 16, height: 54 },
  searchBtn: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  pill: { flexDirection: "row", alignItems: "center", gap: 5, borderRadius: r5.pill, paddingHorizontal: 12, paddingVertical: 7, alignSelf: "flex-start" },
  pillSmall: { paddingHorizontal: 9, paddingVertical: 3 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, paddingVertical: 8 },
  rowIcon: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
});


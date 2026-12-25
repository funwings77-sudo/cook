import { type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { t } from "@sotdam/shared";
import { Text } from "./Text";
import { fonts, glass, r5, size, space, press, usePalette, onPhoto } from "./theme";

/** v6.1 부품(DESIGN.md 12.2): 섹션 머리 · 행동 알약 · 정보 타일 · 체크박스 · 주황 옅은 배지 · 진행 원. */

type IconName = keyof typeof Ionicons.glyphMap;

/** 섹션 머리(v6.1): 굵은 18px 제목 + 오른쪽 muted "더보기 ›". */
export function SectionHead({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  const p = usePalette();
  return (
    <View style={styles.head}>
      <Text variant="h2" accessibilityRole="header" style={{ flex: 1 }}>
        {title}
      </Text>
      {action && onAction ? (
        <Pressable onPress={onAction} accessibilityRole="button" accessibilityLabel={`${title} ${action}`} hitSlop={6} style={styles.headAction}>
          <Text variant="caption" color={p.muted}>
            {action}
          </Text>
          <Ionicons name="chevron-forward" size={14} color={p.muted} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** 행동 알약(상세 보조 줄, v6.1): 투명 + line 테두리 + orange 아이콘. accent=orange 채움 주요 행동. */
export function ActionPill({ label, icon, glyph, onPress, accent, done }: { label: string; icon?: IconName; glyph?: string; onPress: () => void; accent?: boolean; done?: boolean }) {
  const p = usePalette();
  const fg = accent ? p.onAccent : p.text;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={{ top: 4, bottom: 4 }}
      style={({ pressed }) => [styles.action, accent ? { backgroundColor: p.accent } : { borderWidth: 1, borderColor: p.line, backgroundColor: pressed ? p.surface : "transparent" }, press(pressed, "md", 0.85)]}
    >
      {glyph ? (
        <Text style={{ color: accent ? p.onAccent : p.gold, fontSize: 16, fontWeight: "700" }}>{glyph}</Text>
      ) : icon ? (
        <Ionicons name={done ? "checkmark" : icon} size={17} color={accent ? fg : done ? p.success : p.gold} />
      ) : null}
      <Text variant="bodyBold" color={fg} style={{ fontSize: 14 }} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

/** 정보 타일(4칸 중 하나): 위 작은 이름 → 숫자 큰 글자 + 단위(faint), 또는 직접 넣은 내용(난이도 막대). */
export function InfoTile({ label, value, unit, children, a11y }: { label: string; value?: string; unit?: string; children?: ReactNode; a11y?: string }) {
  const p = usePalette();
  return (
    <View style={[styles.tile, glass(p)]} accessible accessibilityLabel={a11y ?? `${label} ${value ?? ""}${unit ?? ""}`}>
      <Text variant="caption" color={p.muted} numberOfLines={1}>
        {label}
      </Text>
      {children ?? (
        <Text numberOfLines={1} adjustsFontSizeToFit>
          <Text variant="number">{value}</Text>
          {unit ? (
            <Text variant="caption" color={p.faint}>
              {` ${unit}`}
            </Text>
          ) : null}
        </Text>
      )}
    </View>
  );
}

/** 난이도 막대: 3칸 중 n칸 saffron. */
export function LevelBars({ n }: { n: 1 | 2 | 3 }) {
  const p = usePalette();
  return (
    <View style={styles.bars}>
      {[1, 2, 3].map((i) => (
        <View key={i} style={[styles.barCell, { height: 8 + i * 6, backgroundColor: i <= n ? p.accent : p.surface2 }]} />
      ))}
    </View>
  );
}


/** 주황 체크박스(v6.1): 체크 = orange 채움 + 흰 체크, 아니면 line 테두리. 보이는 크기 22, 누르는 곳은 부모 줄(48 이상). */
export function CheckBox({ checked, size: d = 22 }: { checked: boolean; size?: number }) {
  const p = usePalette();
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      style={[styles.check, { width: d, height: d, borderRadius: 6 }, checked ? { backgroundColor: p.accent, borderColor: p.accent } : { borderColor: p.faint }]}
    >
      {checked ? <Ionicons name="checkmark" size={d - 6} color={p.onAccent} /> : null}
    </View>
  );
}

/** 주황 옅은 배지(orangeSoft 바탕 + orange 테두리·글자): '추천'·시간 배지. */
export function SoftBadge({ label, icon, onPhoto: over }: { label: string; icon?: IconName; onPhoto?: boolean }) {
  const p = usePalette();
  const fg = over ? onPhoto.text : p.gold;
  return (
    <View style={[styles.soft, { backgroundColor: over ? onPhoto.bg : p.accentSoft, borderColor: over ? onPhoto.line : "#e0b04a" }]}>
      {icon ? <Ionicons name={icon} size={13} color={fg} /> : null}
      <Text variant="caption" color={fg} style={{ fontFamily: fonts.bold }} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

/**
 * 진행 원(그림 라이브러리 없이): 테두리 4면을 네 토막(위→오른쪽→아래→왼쪽)으로 보고, 지난 만큼 orange.
 * 가운데 "60%". 25% 단위로 칠하므로 정확한 숫자는 가운데 글자로 읽는다.
 */
export function ProgressRing({ pct, size: d = 56 }: { pct: number; size?: number }) {
  const p = usePalette();
  const v = Math.max(0, Math.min(100, Math.round(pct)));
  const on = (from: number) => (v > from ? p.accent : p.surface2);
  return (
    <View style={{ width: d, height: d, alignItems: "center", justifyContent: "center" }} accessible accessibilityLabel={t("{v}% 샀어요", { v })}>
      <View
        style={{
          position: "absolute",
          width: d,
          height: d,
          borderRadius: d / 2,
          borderWidth: 5,
          borderTopColor: on(0),
          borderRightColor: on(25),
          borderBottomColor: on(50),
          borderLeftColor: on(75),
          transform: [{ rotate: "45deg" }],
        }}
      />
      <Text variant="caption" style={{ fontFamily: fonts.heavy, fontSize: 13 }}>
        {v}%
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 32 },
  headAction: { flexDirection: "row", alignItems: "center", gap: 2, minHeight: size.touchMin, paddingLeft: 8 },
  action: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 40, borderRadius: r5.pill, paddingHorizontal: 14 },
  tile: { flex: 1, borderRadius: 18, paddingHorizontal: 10, paddingVertical: 12, gap: 6, minHeight: 84 },
  bars: { flexDirection: "row", alignItems: "flex-end", gap: 4, height: 28 },
  barCell: { width: 10, borderRadius: 3 },
  check: { borderWidth: 2, alignItems: "center", justifyContent: "center" },
  soft: { flexDirection: "row", alignItems: "center", gap: 4, borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3, alignSelf: "flex-start" },
});

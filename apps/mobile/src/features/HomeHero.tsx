import type { ReactNode } from "react";
import { Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { Image } from "expo-image";
import { getLocale, levelLabel, t, type DishInfo, type Level } from "@sotdam/shared";
import { Cover } from "@/ui/Cover";
import { Ionicons } from "@/ui/Icon";
import { Text } from "@/ui/Text";
import { fonts, space, usePalette } from "@/ui/theme";
import { minutesLabel } from "@/lib/recipes";

const CREAM = "#fbf3eb";

/** 홈 머리(DESIGN §29, 웹 HomeHero 와 같다): 크림 바탕 + 손글씨 한 줄 · 명조 큰 제목 · 오른쪽으로 잘리는 그릇 · 검색 · 초록 상자 */
export function HomeHero({ head, onSearch, onFilter, filterOn, children }: { head: ReactNode; onSearch: () => void; onFilter: () => void; filterOn: boolean; children: ReactNode }) {
  const p = usePalette();
  const w = Math.min(useWindowDimensions().width, 560);
  const title = t("오늘 뭐 만들어 볼까요?");
  const long = title.length > 18;
  const fs = getLocale() === "ja" ? w * 0.066 : long ? Math.min(32, Math.max(22, w * 0.072)) : Math.min(44, Math.max(32, w * 0.104));
  const words = !["ja", "zh", "zh-Hant", "th"].includes(getLocale());
  const pen = ["ko", "en", "fil"].includes(getLocale());
  return (
    <View style={styles.hero}>
      {/* 위로 당겨도 크림색이 이어지게 넉넉히 칠한다 */}
      <View style={[StyleSheet.absoluteFill, { top: -600, backgroundColor: CREAM }]} />
      <View style={styles.fade} />
      {head}
      <View>
        <Image source={require("../../assets/home/bowl.webp")} style={{ position: "absolute", right: -space.screenX - w * 0.29, bottom: -20, width: w * 0.84, height: w * 0.84 }} contentFit="contain" accessible={false} />
        <View style={{ width: "53%", paddingTop: 24, minHeight: w * 0.64 }}>
          <Text color="#a9512c" maxFontSizeMultiplier={1.2} style={pen ? styles.pen : styles.penPlain}>{t("맛있는 하루,")}</Text>
{/* 안드로이드는 한글을 글자 사이에서 끊는다 → 낱말마다 따로 놓아 낱말째 줄을 바꾼다 */}
          <View accessible accessibilityRole="header" accessibilityLabel={title} style={{ flexDirection: "row", flexWrap: "wrap", columnGap: fs * 0.24 }}>
            {(words ? title.split(" ") : [title]).map((x, i) => (
              <Text key={i} maxFontSizeMultiplier={1.15} style={{ fontFamily: "HeroSerif", fontSize: fs, lineHeight: fs * 1.24, letterSpacing: long ? -0.3 : -1.2 }}>{x}</Text>
            ))}
          </View>
          <Text variant="caption" color="#4f4a42" style={{ marginTop: 10, paddingRight: 28 }}>{t("맛있는 레시피를 골라 한 단계씩 따라 해요.")}</Text>
        </View>
        <View style={styles.search}>
          <Pressable onPress={onSearch} accessibilityRole="button" accessibilityLabel={t("찾기. 요리 이름이나 재료로 찾아요")} style={styles.searchMain}>
            <Text color={p.muted} numberOfLines={1} style={{ flex: 1 }}>{t("레시피·재료 검색")}</Text>
            <Ionicons name="search" size={20} color={p.text} />
          </Pressable>
          <Pressable onPress={onFilter} accessibilityRole="button" accessibilityLabel={filterOn ? t("거르기 닫기") : t("거르기")} accessibilityState={{ expanded: filterOn }} style={[styles.filter, filterOn && { backgroundColor: p.accentSoft }]}>
            <Ionicons name="options-outline" size={18} color={filterOn ? p.gold : p.text} />
          </Pressable>
        </View>
      </View>
      {children}
    </View>
  );
}

/** 초록 상자: 하던 요리가 있으면 이어서 하기, 없으면 오늘의 추천 */
export function HeroCard({ title, name, cover, dish, label, onPress, onMore, sub, progress, minutes, level }: {
  title: string; name: string; cover?: string | null; dish?: DishInfo; label: string; onPress: () => void; onMore?: () => void;
  sub?: string; progress?: number; minutes?: number; level?: Level;
}) {
  const p = usePalette();
  const on = level ? { EASY: 1, MEDIUM: 2, CHALLENGE: 3 }[level] : 0;
  return (
    <View style={styles.green}>
      <View style={styles.greenHead}>
        <Text color="#fff" accessibilityRole="header" style={{ flex: 1, fontSize: 18, lineHeight: 24, letterSpacing: -0.5 }}>{title}</Text>
        {onMore ? <Pressable onPress={onMore} accessibilityRole="button" style={styles.more}><Text variant="caption" color="#fff">{t("더보기")}</Text></Pressable> : null}
      </View>
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [styles.card, { opacity: pressed ? 0.9 : 1 }]}>
        <Cover uri={cover} dish={dish} style={{ width: "38%" }} />
        <View style={styles.cardText}>
          <Text variant="bodyBold" numberOfLines={2}>{name}</Text>
          {sub ? <Text variant="caption" color="#5d574d" style={styles.small}>{sub}</Text> : null}
          {progress != null ? <View style={styles.bar}><View style={[styles.bar, { marginTop: 0, backgroundColor: p.accent, width: `${Math.round(progress * 100)}%` }]} /></View> : null}
          {minutes != null && level ? (
            <View style={styles.facts}>
              <View style={styles.fact}><Ionicons name="time-outline" size={14} color="#5d574d" /><Text variant="caption" color="#5d574d" style={styles.small}>{minutesLabel(minutes)}</Text></View>
              <View style={styles.fact}>
                <View style={styles.levels}>{[6, 9, 12].map((h, i) => <View key={h} style={{ width: 3, height: h, borderRadius: 1, backgroundColor: i < on ? "#5d574d" : "#cfc6b8" }} />)}</View>
                <Text variant="caption" color="#5d574d" style={styles.small}>{levelLabel[level]}</Text>
              </View>
            </View>
          ) : null}
        </View>
        <View style={styles.play}><Ionicons name="play" size={15} color="#fff" /></View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { marginTop: -20, marginHorizontal: -space.screenX, paddingHorizontal: space.screenX, paddingBottom: 22 },
  fade: { position: "absolute", left: 0, right: 0, bottom: 0, height: 120, backgroundImage: `linear-gradient(180deg, ${CREAM} 0%, #ffffff 100%)` },
  pen: { fontFamily: "HeroPen", fontSize: 29, lineHeight: 36, letterSpacing: 0, transform: [{ rotate: "-3deg" }], transformOrigin: "left bottom" },
  penPlain: { fontFamily: fonts.medium, fontSize: 17, lineHeight: 28 },
  search: { marginTop: 20, width: "68%", minHeight: 52, borderRadius: 26, borderWidth: 1, borderColor: "#ece2d6", backgroundColor: "#fffdfa", flexDirection: "row", alignItems: "center", paddingLeft: 18, paddingRight: 4 },
  searchMain: { flex: 1, minHeight: 48, flexDirection: "row", alignItems: "center", gap: 8 },
  filter: { width: 44, height: 48, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  green: { marginTop: 24, borderRadius: 24, backgroundColor: "#5f6440", padding: 12 },
  greenHead: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52, paddingLeft: 8, paddingRight: 4, paddingBottom: 8 },
  more: { minHeight: 44, minWidth: 48, alignItems: "flex-end", justifyContent: "center" },
  card: { minHeight: 124, borderRadius: 20, overflow: "hidden", backgroundColor: "#fbf6ef", flexDirection: "row", alignItems: "stretch" },
  cardText: { flex: 1, justifyContent: "center", gap: 6, paddingVertical: 12, paddingLeft: 14 },
  small: { fontSize: 13, lineHeight: 18 },
  facts: { flexDirection: "row", flexWrap: "wrap", columnGap: 12, rowGap: 2 },
  fact: { flexDirection: "row", alignItems: "center", gap: 4 },
  levels: { flexDirection: "row", alignItems: "flex-end", gap: 2 },
  bar: { height: 6, borderRadius: 3, overflow: "hidden", marginTop: 2, backgroundColor: "#e6ddd0" },
  play: { width: 42, height: 42, borderRadius: 21, backgroundColor: "#c0532f", alignItems: "center", justifyContent: "center", alignSelf: "center", marginHorizontal: 10, paddingLeft: 2 },
});

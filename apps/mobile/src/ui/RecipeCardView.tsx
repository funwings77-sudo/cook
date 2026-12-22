import { memo, useCallback } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { countryName, levelLabel, serverWord, t, won, type AdSlot, type RecipeCard } from "@sotdam/shared";
import { api } from "@/lib/api";
import { minutesLabel } from "@/lib/recipes";
import { useToggleSave } from "@/lib/saveRecipe";
import { flavorLabel } from "@/lib/v4labels";
import { Cover } from "./Cover";
import { Text } from "./Text";
import { fonts, glass, heroFade, r5, scrimCircle, press, usePalette } from "./theme";
import { SponsorBadge } from "./V4";
import { IconCircle, TimePill } from "./V5";

/** 카드 아래 정보 판의 한 줄 설명: 맛·특징(있으면) 또는 나라·난이도. */
export function recipeDescriptor(r: RecipeCard) {
  const flavors = (r.flavors ?? []).slice(0, 2).map((f) => flavorLabel[f]).filter(Boolean);
  return flavors.length ? flavors.join(", ") : `${countryName[r.country] ?? r.country} · ${levelLabel[r.level]}`;
}

const openRecipe = (id: number) => router.push({ pathname: "/recipe/[id]", params: { id: String(id) } });

/** 격자 레시피 카드(v6.1, 2열, DESIGN.md 12.2): 위 사진(4:3, 글자 없음) + 오른쪽 위 작은 하트 원 → 아래 굵은 제목 1줄 + "★ 4.8 · ⏱ 25분". */
export const RecipeCardView = memo(function RecipeCardView({ r }: { r: RecipeCard }) {
  const p = usePalette();
  const open = useCallback(() => openRecipe(r.id), [r.id]);
  const { saved, toggle } = useToggleSave(r);
  const rating = r.rating ? r.rating.toFixed(1) : null;
  const meta = `${countryName[r.country] ?? r.country} · ${minutesLabel(r.minutes)} · ${levelLabel[r.level]}`;
  return (
    <View style={styles.card}>
      <Pressable
        onPress={open}
        accessibilityRole="button"
        accessibilityLabel={`${r.sponsor ? t("광고, {brand} 협찬, ", { brand: r.sponsor.brand }) : ""}${r.title}, ${meta}${rating ? t(", 별점 {rating}", { rating }) : ""}${r.access !== "FREE" ? t(", 잠김") : ""}`}
        style={({ pressed }) => [styles.press, press(pressed, "card")]}
      >
        <View>
          <Cover uri={r.coverUrl} category={r.category} dish={r} style={styles.cover} placeholderColor={dominant(r)} />
          {r.access !== "FREE" ? (
            <View style={[styles.lock, { backgroundColor: scrimCircle }]}>
              <Ionicons name="lock-closed" size={12} color="#ffffff" />
              <Text variant="caption" color="#ffffff" style={{ fontFamily: fonts.bold }}>
                {r.access === "PAID" && r.priceKrw ? won(r.priceKrw) : t("구독")}
              </Text>
            </View>
          ) : null}
          {r.sponsor ? (
            <View style={styles.sponsor} pointerEvents="none">
              <SponsorBadge sponsor={r.sponsor} overlay />
            </View>
          ) : null}
        </View>
        <View style={styles.info}>
          <Text variant="bodyBold" numberOfLines={2} style={styles.title}>
            {r.title}
          </Text>
          <Text variant="caption" color={p.muted} numberOfLines={1}>
            {rating ? (
              <Text variant="caption" color={p.star}>
                {"★ "}
              </Text>
            ) : null}
            {rating ? `${rating} · ` : ""}⏱ {minutesLabel(r.minutes)}
          </Text>
          {r.haveCount !== undefined ? (
            <Text variant="caption" color={p.success} style={{ fontFamily: fonts.bold }} numberOfLines={1}>
              {t("{total}개 중 {have}개 있어요", { total: r.totalIngredients, have: r.haveCount })}
            </Text>
          ) : null}
        </View>
      </Pressable>
      <View style={styles.heart}>
        <IconCircle icon={saved ? "heart" : "heart-outline"} label={saved ? t("{title} 저장 취소", { title: r.title }) : t("{title} 저장", { title: r.title })} onPress={toggle} size={34} tone="scrim" color={saved ? p.gold : "#ffffff"} />
      </View>
    </View>
  );
});

/**
 * 목록 줄 레시피(DESIGN.md 14.2): 카드 없이 화면 폭 그대로 — 왼쪽 정사각 사진 108(모서리 8) /
 * 오른쪽 제목 2줄(보통 굵기) → 나라 · 난이도 · 지역(옅게) → 시간(굵게, 주황) → 오른쪽 아래 별점.
 * 줄 사이 가는 선은 목록(ItemSeparator)이 그린다.
 */
export const RecipeRowView = memo(function RecipeRowView({ r }: { r: RecipeCard }) {
  const p = usePalette();
  const open = useCallback(() => openRecipe(r.id), [r.id]);
  const { saved, toggle } = useToggleSave(r);
  const rating = r.rating ? r.rating.toFixed(1) : null;
  const meta = [countryName[r.country] ?? r.country, levelLabel[r.level], r.region].filter(Boolean).join(" · ");
  return (
    <View style={styles.row}>
      <Pressable
        onPress={open}
        accessibilityRole="button"
        accessibilityLabel={`${r.sponsor ? t("광고, {brand} 협찬, ", { brand: r.sponsor.brand }) : ""}${r.title}, ${meta}, ${minutesLabel(r.minutes)}${rating ? t(", 별점 {rating}", { rating }) : ""}${r.access !== "FREE" ? t(", 잠김") : ""}`}
        style={({ pressed }) => [styles.rowPress, press(pressed, "card")]}
      >
        <View style={styles.rowThumb}>
          <Cover uri={r.coverUrl} category={r.category} dish={r} style={StyleSheet.absoluteFill} placeholderColor={dominant(r)} />
          {r.access !== "FREE" ? (
            <View style={[styles.rowLock, { backgroundColor: scrimCircle }]}>
              <Ionicons name="lock-closed" size={11} color="#ffffff" />
            </View>
          ) : null}
        </View>
        <View style={styles.rowInfo}>
          <Text variant="body" numberOfLines={2} style={styles.rowTitle}>
            {r.title}
          </Text>
          <Text variant="caption" color={p.faint} numberOfLines={1}>
            {meta}
          </Text>
          <Text variant="bodyBold" color={p.gold} style={{ marginTop: 2 }}>
            ⏱ {minutesLabel(r.minutes)}
          </Text>
          {r.haveCount !== undefined ? (
            <Text variant="caption" color={p.success} style={{ fontFamily: fonts.bold }} numberOfLines={1}>
              {t("{total}개 중 {have}개 있어요", { total: r.totalIngredients, have: r.haveCount })}
            </Text>
          ) : null}
          <View style={{ flex: 1 }} />
          {rating || r.sponsor ? (
            <View style={styles.rowFoot}>
              {r.sponsor ? <SponsorBadge sponsor={r.sponsor} /> : null}
              {rating ? (
                <Text variant="caption" color={p.muted}>
                  <Text variant="caption" color={p.star}>{"★ "}</Text>
                  {rating}
                </Text>
              ) : null}
            </View>
          ) : null}
        </View>
      </Pressable>
      <View style={styles.rowHeart}>
        <IconCircle icon={saved ? "heart" : "heart-outline"} label={saved ? t("{title} 저장 취소", { title: r.title }) : t("{title} 저장", { title: r.title })} onPress={toggle} size={34} tone="scrim" color={saved ? p.gold : "#ffffff"} />
      </View>
    </View>
  );
});

/** 목록 줄 광고: 줄 모양 그대로, 항상 '광고' 표기 */
export const AdRowView = memo(function AdRowView({ ad }: { ad: AdSlot }) {
  const p = usePalette();
  const onPress = useCallback(() => {
    api.ads.click(ad.impressionId).catch(() => undefined);
    if (ad.landingRecipeId) openRecipe(ad.landingRecipeId);
  }, [ad]);
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={t("광고, {advertiser}, {title}", { advertiser: serverWord(ad.advertiser), title: ad.title })} style={({ pressed }) => [styles.rowPress, press(pressed, "card")]}>
      <View style={styles.rowThumb}>
        <Cover uri={ad.imageUrl} style={StyleSheet.absoluteFill} dish={{ title: ad.title }} />
      </View>
      <View style={styles.rowInfo}>
        <Text variant="body" numberOfLines={2} style={styles.rowTitle}>{ad.title}</Text>
        <Text variant="caption" color={p.faint} numberOfLines={1}>{t("광고 · {advertiser}", { advertiser: serverWord(ad.advertiser) })}</Text>
      </View>
    </Pressable>
  );
});

/** 서버가 사진 평균색을 주면 그것으로 자리를 채운다(필드가 없으면 따뜻한 갈색). */
export const dominant = (r: object) => (r as { dominantColor?: string }).dominantColor;

/**
 * 대표 카드(v6 홈 캐러셀): 모서리 28, 사진 가득 + 아래 어두운 그라데이션 위 세리프 제목·한 줄 소개·원형 ↗,
 * 왼쪽 위 시간 알약(어두운 반투명 + 시계), 오른쪽 위 하트 원.
 */
export const RecipeHeroCard = memo(function RecipeHeroCard({ r, width }: { r: RecipeCard; width: number }) {
  const p = usePalette();
  const open = useCallback(() => openRecipe(r.id), [r.id]);
  const { saved, toggle } = useToggleSave(r);
  const rating = r.rating ? r.rating.toFixed(1) : null;
  return (
    <View style={[styles.hero, { width, height: Math.round(width * 1.12), backgroundColor: p.photo }]}>
      <Pressable
        onPress={open}
        accessibilityRole="button"
        accessibilityLabel={`${r.sponsor ? t("광고, {brand} 협찬, ", { brand: r.sponsor.brand }) : ""}${r.title}, ${minutesLabel(r.minutes)}${rating ? t(", 별점 {rating}", { rating }) : ""}${r.access !== "FREE" ? t(", 잠김") : ""}`}
        style={({ pressed }) => [StyleSheet.absoluteFill, press(pressed, "card", 0.92)]}
      >
        <Cover uri={r.coverUrl} category={r.category} dish={r} style={StyleSheet.absoluteFill} placeholderColor={dominant(r)} />
        <View style={[StyleSheet.absoluteFill, heroFade("strong"), { top: "38%" }]} pointerEvents="none" />
        <View style={styles.heroTop} pointerEvents="none">
          <TimePill label={minutesLabel(r.minutes)} />
          {rating ? <TimePill label={rating} icon="star" /> : null}
        </View>
        <View style={styles.heroBottom} pointerEvents="none">
          <View style={styles.heroBadges}>
            {r.sponsor ? <SponsorBadge sponsor={r.sponsor} overlay /> : null}
            {r.access !== "FREE" ? (
              <View style={[styles.lockInline, { backgroundColor: scrimCircle }]}>
                <Ionicons name="lock-closed" size={12} color="#ffffff" />
                <Text variant="caption" color="#ffffff">
                  {r.access === "PAID" && r.priceKrw ? won(r.priceKrw) : t("구독")}
                </Text>
              </View>
            ) : null}
          </View>
          <View style={styles.heroRow}>
            <View style={{ flex: 1, gap: 4 }}>
              <Text variant="display" color="#ffffff" numberOfLines={2} style={styles.heroTitle}>
                {r.title}
              </Text>
              <Text variant="caption" color="rgba(255,255,255,0.82)" numberOfLines={1}>
                {recipeDescriptor(r)} · {serverWord(r.creator.displayName)}
              </Text>
            </View>
            <View style={[styles.go, { backgroundColor: p.accent }]}>
              <Ionicons name="arrow-up" size={22} color={p.onAccent} style={{ transform: [{ rotate: "45deg" }] }} />
            </View>
          </View>
        </View>
      </Pressable>
      <View style={styles.heroHeart}>
        <IconCircle icon={saved ? "heart" : "heart-outline"} label={saved ? t("{title} 저장 취소", { title: r.title }) : t("{title} 저장", { title: r.title })} onPress={toggle} tone="scrim" color={saved ? p.gold : "#ffffff"} />
      </View>
    </View>
  );
});

/**
 * 넓은 레시피 카드(v9 홈 '인기 레시피', DESIGN §18.4): 사진이 카드 전체(모서리 24, 높이 224)를 채우고 아래 먹색 그라데이션 위에 글자.
 * 왼쪽 위 = 시간 알약, 오른쪽 위 = 반투명 원 하트(저장), 아래 = 머리말 · 제목, 오른쪽 아래 = 호박 노랑 원 화살표.
 */
export const WideRecipeCard = memo(function WideRecipeCard({ r, label }: { r: RecipeCard; label?: string }) {
  const p = usePalette();
  const open = useCallback(() => openRecipe(r.id), [r.id]);
  const { saved, toggle } = useToggleSave(r);
  return (
    <View>
      <Pressable
        onPress={open}
        accessibilityRole="button"
        accessibilityLabel={`${label ? label + ", " : ""}${r.sponsor ? t("광고, {brand} 협찬, ", { brand: r.sponsor.brand }) : ""}${r.title}, ${minutesLabel(r.minutes)}${r.access !== "FREE" ? t(", 잠김") : ""}`}
        style={({ pressed }) => [styles.wide, { backgroundColor: p.surface }, press(pressed, "card", 0.9)]}
      >
        <View style={styles.wideImg}>
          <Cover uri={r.coverUrl} category={r.category} dish={r} style={StyleSheet.absoluteFill} placeholderColor={dominant(r)} />
        </View>
        <View pointerEvents="none" style={[styles.wideFade, { backgroundImage: "linear-gradient(0deg, #120e06 0%, rgba(18,14,6,0.45) 50%, rgba(18,14,6,0) 100%)" }]} />
        <View pointerEvents="none" style={styles.wideTitle}>
          {label ? <Text variant="eyebrow" color={p.gold}>{label}</Text> : null}
          <Text variant="bodyBold" color={p.text} numberOfLines={2} style={styles.wideTitleText}>{r.title}</Text>
        </View>
        <View pointerEvents="none" style={[styles.wideArrow, { backgroundColor: p.accent }]}>
          <Ionicons name="arrow-up-outline" size={18} color={p.onAccent} style={{ transform: [{ rotate: "45deg" }] }} />
        </View>
        <View pointerEvents="none" style={styles.wideBottom}>
          <View style={styles.wideTime}>
            <Ionicons name="time-outline" size={14} color={p.gold} />
            <Text variant="caption" color={p.text} style={{ fontFamily: fonts.bold }}>{minutesLabel(r.minutes)}</Text>
          </View>
          {r.access !== "FREE" ? (
            <View style={styles.wideTime}>
              <Ionicons name="lock-closed" size={12} color="#ffffff" />
              <Text variant="caption" color="#ffffff">{r.access === "PAID" && r.priceKrw ? won(r.priceKrw) : t("구독")}</Text>
            </View>
          ) : null}
          {r.sponsor ? <SponsorBadge sponsor={r.sponsor} overlay /> : null}
        </View>
      </Pressable>
      <Pressable
        onPress={toggle}
        accessibilityRole="button"
        accessibilityState={{ selected: saved }}
        accessibilityLabel={saved ? t("{title} 저장 빼기", { title: r.title }) : t("{title} 저장하기", { title: r.title })}
        style={({ pressed }) => [styles.wideHeartHit, press(pressed, "icon")]}
      >
        <View style={styles.wideHeart}>
          <Ionicons name={saved ? "heart" : "heart-outline"} size={18} color={saved ? p.accent : p.text} />
        </View>
      </Pressable>
    </View>
  );
});

/**
 * 오늘의 추천 카드(v6.1 홈, DESIGN.md 12.2): surface 카드(모서리 22) — 위 사진(16:10) 왼쪽 아래 orangeSoft '추천' 배지,
 * 아래 판: 굵은 제목 + muted 한 줄 + 오른쪽 orange 테두리 알약 "♥ 저장"(저장되면 채움).
 */
export const TodayCard = memo(function TodayCard({ r }: { r: RecipeCard }) {
  const p = usePalette();
  const open = useCallback(() => openRecipe(r.id), [r.id]);
  const { saved, toggle } = useToggleSave(r);
  const rating = r.rating ? r.rating.toFixed(1) : null;
  return (
    <View>
      <Pressable
        onPress={open}
        accessibilityRole="button"
        accessibilityLabel={`${t("오늘의 추천, ")}${r.sponsor ? t("광고, {brand} 협찬, ", { brand: r.sponsor.brand }) : ""}${r.title}, ${minutesLabel(r.minutes)}${rating ? t(", 별점 {rating}", { rating }) : ""}${r.access !== "FREE" ? t(", 잠김") : ""}`}
        style={({ pressed }) => [styles.today, press(pressed, "card", 0.9)]}
      >
        <Cover uri={r.coverUrl} category={r.category} dish={r} style={styles.todayImg} placeholderColor={dominant(r)} />
        {/* v7.1 표지: 사진 아래쪽 검은 그라데이션 위에 금빛 머리말 + 명조 큰 제목 */}
        <View style={styles.todayFade} pointerEvents="none" />
        <View style={styles.todayTop} pointerEvents="none">
          {r.sponsor ? <SponsorBadge sponsor={r.sponsor} overlay /> : null}
          {r.access !== "FREE" ? (
            <View style={[styles.lockInline, { backgroundColor: scrimCircle }]}>
              <Ionicons name="lock-closed" size={12} color="#ffffff" />
              <Text variant="caption" color="#ffffff">
                {r.access === "PAID" && r.priceKrw ? won(r.priceKrw) : t("구독")}
              </Text>
            </View>
          ) : null}
        </View>
        <View style={styles.todayText} pointerEvents="none">
          <View style={styles.eyebrowRow}>
            <View style={[styles.goldRule, { backgroundColor: p.gold }]} />
            <Text variant="eyebrow" color={p.gold}>
              {t("오늘의 추천")}
            </Text>
          </View>
          <Text variant="display" color="#ffffff" numberOfLines={2} style={styles.todayTitle}>
            {r.title}
          </Text>
          <Text variant="caption" color="rgba(255,255,255,0.82)" numberOfLines={1}>
            {rating ? `★ ${rating} · ` : ""}⏱ {minutesLabel(r.minutes)} · {recipeDescriptor(r)}
          </Text>
        </View>
      </Pressable>
      <View style={styles.todayPanel}>
        <Pressable
          onPress={toggle}
          accessibilityRole="button"
          accessibilityState={{ selected: saved }}
          accessibilityLabel={saved ? t("{title} 저장 취소", { title: r.title }) : t("{title} 저장", { title: r.title })}
          hitSlop={{ top: 4, bottom: 4 }}
          style={({ pressed }) => [styles.savePill, { borderColor: p.gold, backgroundColor: saved ? p.gold : "transparent" }, press(pressed, "sm", 0.8)]}
        >
          <Ionicons name={saved ? "heart" : "heart-outline"} size={16} color={saved ? p.onIvory : p.gold} />
          <Text variant="bodyBold" color={saved ? p.onIvory : p.gold} style={{ fontSize: 15 }}>
            {saved ? t("저장됨") : t("저장")}
          </Text>
        </Pressable>
      </View>
    </View>
  );
});

/** 광고 카드: 항상 '광고' 표기. */
export const AdCardView = memo(function AdCardView({ ad }: { ad: AdSlot }) {
  const p = usePalette();
  const onPress = useCallback(() => {
    api.ads.click(ad.impressionId).catch(() => undefined);
    if (ad.landingRecipeId) openRecipe(ad.landingRecipeId);
  }, [ad]);
  return (
    <View style={[styles.card, glass(p)]}>
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={t("광고, {advertiser}, {title}", { advertiser: serverWord(ad.advertiser), title: ad.title })} style={styles.press}>
        <View>
          <Cover uri={ad.imageUrl} style={styles.cover} dish={{ title: ad.title }} />
          <View style={styles.adLabel}>
            <Text variant="caption" color="#111413" style={{ fontFamily: fonts.bold }}>
              {ad.label ?? t("광고")}
            </Text>
          </View>
        </View>
        <View style={styles.info}>
          <Text variant="bodyBold" numberOfLines={1} style={styles.title}>
            {ad.title}
          </Text>
          <Text variant="caption" color={p.muted} numberOfLines={1}>
            {t("광고 · {advertiser}", { advertiser: serverWord(ad.advertiser) })}
          </Text>
        </View>
      </Pressable>
    </View>
  );
});

const styles = StyleSheet.create({
  wide: { height: 224, borderRadius: 24, overflow: "hidden" },
  wideImg: { position: "absolute", top: 0, bottom: 0, right: 0, left: 0 },
  wideFade: { position: "absolute", top: 0, bottom: 0, left: 0, right: 0 },
  wideTitle: { position: "absolute", left: 20, right: 76, bottom: 20, gap: 4 },
  wideTitleText: { fontSize: 21, lineHeight: 27, fontFamily: fonts.bold, letterSpacing: -0.4, textShadowColor: "rgba(0,0,0,0.5)", textShadowRadius: 8 },
  wideArrow: { position: "absolute", right: 18, bottom: 20, width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  wideBottom: { position: "absolute", left: 12, top: 12, flexDirection: "row", alignItems: "center", gap: 6 },
  wideTime: { flexDirection: "row", alignItems: "center", gap: 5, height: 32, paddingHorizontal: 12, borderRadius: 16, backgroundColor: "rgba(18,14,6,0.8)" },
  wideHeartHit: { position: "absolute", right: 6, top: 6, width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  wideHeart: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(18,14,6,0.8)" },
  card: { flex: 1 },
  press: { gap: 0 },
  title: { fontFamily: fonts.serif, fontSize: 17, lineHeight: 22, letterSpacing: -0.3 },
  heart: { position: "absolute", top: 7, right: 7 },
  cover: { width: "100%", aspectRatio: 4 / 5, borderRadius: 14, overflow: "hidden" },
  info: { paddingTop: 10, paddingBottom: 8, gap: 3 },
  lock: { position: "absolute", top: 10, left: 10, flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 },
  sponsor: { position: "absolute", left: 6, right: 6, bottom: 6 },
  adLabel: { position: "absolute", top: 10, right: 10, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 2, backgroundColor: "rgba(255,255,255,0.92)" },
  hero: { borderRadius: r5.card, overflow: "hidden" },
  today: { borderRadius: 18, overflow: "hidden" },
  todayImg: { width: "100%", aspectRatio: 4 / 5 },
  todayFade: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, backgroundImage: "linear-gradient(180deg, rgba(0,0,0,0) 38%, rgba(0,0,0,0.35) 62%, rgba(0,0,0,0.82) 100%)" },
  todayTop: { position: "absolute", left: 14, top: 14, right: 14, flexDirection: "row", flexWrap: "wrap", gap: 6, alignItems: "center" },
  todayText: { position: "absolute", left: 20, right: 20, bottom: 20, gap: 8 },
  todayTitle: { fontSize: 30, lineHeight: 36 },
  eyebrowRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  goldRule: { width: 24, height: 1 },
  todayPanel: { flexDirection: "row", justifyContent: "flex-end", paddingTop: 10 },
  savePill: { flexDirection: "row", alignItems: "center", gap: 5, minHeight: 40, borderRadius: 999, borderWidth: 1, paddingHorizontal: 14 },
  heroTop: { flexDirection: "row", gap: 6, padding: 14 },
  heroBottom: { position: "absolute", left: 0, right: 0, bottom: 0, padding: 16, gap: 8 },
  heroBadges: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  heroRow: { flexDirection: "row", alignItems: "flex-end", gap: 12 },
  heroTitle: { fontSize: 26, lineHeight: 31 },
  go: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  heroHeart: { position: "absolute", top: 8, right: 8 },
  row: { position: "relative" },
  rowPress: { flexDirection: "row", gap: 16, paddingVertical: 16, paddingRight: 36 },
  rowThumb: { width: 108, height: 108, borderRadius: 8, overflow: "hidden" },
  rowLock: { position: "absolute", top: 6, left: 6, width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  rowInfo: { flex: 1, minWidth: 0, gap: 2 },
  rowTitle: { fontFamily: fonts.serif, fontSize: 17, lineHeight: 23, letterSpacing: -0.3 },
  rowFoot: { flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 8 },
  rowHeart: { position: "absolute", top: 12, right: -6 },
  lockInline: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 },
});

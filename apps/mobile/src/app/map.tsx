import { useEffect, useMemo, useRef, useState } from "react";
import { Linking, Pressable, ScrollView, StyleSheet, TextInput, View, useWindowDimensions, type ScrollViewInstance } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CONTINENTS, FOOD_TYPES, continentLabel, continentOf, countryName, foodTypeLabel, inContinent, parseCountries, t, type Continent, type FoodType, type MapFilter, type RecipeCard, type WorldMap as World } from "@sotdam/shared";
import { CountryCard } from "@/features/map/CountryCard";
import { DishCard } from "@/features/map/DishCard";
import { FoodIcon, WorldMap, type WorldMapHandle } from "@/features/map/WorldMap";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/useAsync";
import { TextButton } from "@/ui/Button";
import { Chip } from "@/ui/Chip";
import { ErrorState, Skeleton } from "@/ui/States";
import { Ic } from "@/ui/Icon";
import { Text } from "@/ui/Text";
import { fonts, usePalette } from "@/ui/theme";
import { goBack } from "@/ui/V5";

/** 세계 레시피 지도: 위 지도, 아래 거르기 · 나라 상세 · 목록. 로그인 없이 쓴다 */
export default function MapScreen() {
  const p = usePalette(), inset = useSafeAreaInsets(), { height } = useWindowDimensions();
  const params = useLocalSearchParams<{ country?: string; old?: string }>();
  const [cont, setCont] = useState<Continent | null>(null);
  const [text, setText] = useState(""), [q, setQ] = useState("");
  const [type, setType] = useState<FoodType>(), [old, setOld] = useState(params.old === "1"), [photo, setPhoto] = useState(false);
  const [sel, setSel] = useState<{ code: string; region?: string } | null>(() => { const c = parseCountries(params.country)[0]; return c ? { code: c } : null; });
  const [dish, setDish] = useState<RecipeCard | null>(null), [big, setBig] = useState(false), [topH, setTopH] = useState(120), [guide, setGuide] = useState(false);
  useEffect(() => { const id = setTimeout(() => setQ(text.trim()), 400); return () => clearTimeout(id); }, [text]);
  const f: MapFilter = useMemo(() => ({ type, q: q || undefined, old, photo }), [type, q, old, photo]);
  const world = useAsync(() => api.worldMap.world(f), [JSON.stringify(f)]);
  const w: World | undefined = world.data;
  const shown = (w?.pins ?? []).filter((x) => inContinent(x.code, cont)), total = shown.reduce((a, x) => a + x.count, 0);
  const map = useRef<WorldMapHandle>(null), scroll = useRef<ScrollViewInstance>(null), cardY = useRef(0);
  const ready = !!w;
  useEffect(() => { if (!ready || !params.country) return; const c = parseCountries(params.country)[0]; const id = setTimeout(() => c && map.current?.flyCountry(c), 500); return () => clearTimeout(id); }, [ready, params.country]);
  const toCard = () => requestAnimationFrame(() => scroll.current?.scrollTo({ y: cardY.current, animated: true }));
  function pick(code: string, region?: string, move = false) { setSel({ code, region }); setDish(null); if (move) map.current?.flyCountry(code); toCard(); }
  const nothing = !type && !q && !old && !photo;
  return (
    <View style={{ flex: 1, backgroundColor: p.bg }}>
      <View style={{ height: big ? height * 0.78 : height * 0.5 }}>
        <WorldMap ref={map} pins={w?.pins ?? []} cont={cont} sel={sel?.code ?? null} region={sel?.region ?? null} onPick={pick} top={topH} />
        <View style={[styles.top, { paddingTop: inset.top + 6 }]} pointerEvents="box-none" onLayout={(e) => setTopH(e.nativeEvent.layout.height)}>
          <View style={styles.bar} pointerEvents="box-none">
            <Pressable onPress={goBack} accessibilityRole="button" accessibilityLabel={t("뒤로")} style={styles.back}><Ic name="chevronLeft" size={20} /></Pressable>
            <Text variant="topTitle" accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={{ flex: 1, textAlign: "center" }}>{t("세계 레시피 지도")}</Text>
            <Pressable onPress={() => setBig((v) => !v)} accessibilityRole="button" style={styles.dark}><Text variant="body">{big ? t("작게 보기") : t("크게 보기")}</Text></Pressable>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 20, paddingVertical: 8 }}>
            {[null, ...CONTINENTS].map((c) => (
              <Pressable key={c ?? "ALL"} onPress={() => { setCont(c); setSel(null); setDish(null); map.current?.flyContinent(c); }} accessibilityRole="button" accessibilityState={{ selected: cont === c }} style={[styles.dark, cont === c && { backgroundColor: p.accent, borderColor: p.accent }]}>
                <Text variant={cont === c ? "bodyBold" : "body"} style={{ fontSize: 15, lineHeight: 20 }}>{c ? continentLabel[c] : t("전체")}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      </View>

      <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: inset.bottom + 24 }}>
        <View style={{ paddingHorizontal: 20, paddingVertical: 16, gap: 10 }}>
          <TextInput value={text} onChangeText={setText} maxLength={40} placeholder={t("요리, 재료, 지역 찾기")} placeholderTextColor={p.muted} accessibilityLabel={t("요리, 재료, 지역 찾기")} returnKeyType="search" style={[styles.input, { borderColor: p.line, color: p.text }]} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 20 }}>
            <Chip label={t("모든 음식")} selected={!type} onPress={() => setType(undefined)} />
            {FOOD_TYPES.map((x) => <Chip key={x} label={`${foodTypeLabel[x]}${w?.types[x] ? ` ${w.types[x]!.toLocaleString()}` : ""}`} selected={type === x} onPress={() => setType(type === x ? undefined : x)} />)}
          </ScrollView>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            <Chip label={t("옛 요리책 레시피만")} check soft selected={old} onPress={() => setOld(!old)} />
            <Chip label={t("사진 있는 것만")} check soft selected={photo} onPress={() => setPhoto(!photo)} />
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Text variant="caption" color={p.muted} accessibilityLiveRegion="polite" style={{ flex: 1 }}>{w ? t("나라 {c}곳, 레시피 {n}개", { c: shown.length, n: total.toLocaleString() }) : t("세고 있어요")}{world.loading && w ? " …" : ""}</Text>
            {nothing ? null : <TextButton label={t("모두 풀기")} onPress={() => { setText(""); setQ(""); setType(undefined); setOld(false); setPhoto(false); }} />}
          </View>
        </View>
        <View onLayout={(e) => { cardY.current = e.nativeEvent.layout.y; }}>
          {dish ? <DishCard card={dish} back={sel ? countryName[sel.code] ?? sel.code : undefined} onClose={() => { setDish(null); toCard(); }} />
            : sel ? <CountryCard key={sel.code} code={sel.code} region={sel.region} filter={f} onRegion={(r) => setSel({ code: sel.code, region: r })} onType={(x) => setType(type === x ? undefined : x)} onDish={(d) => { setDish(d); toCard(); }} onClose={() => setSel(null)} /> : null}
        </View>
        {sel ? null : world.error && !w ? <View style={{ padding: 16 }}><ErrorState error={world.error} onRetry={world.reload} /></View> : !w ? <View style={{ padding: 16, gap: 8 }}><Skeleton height={64} /><Skeleton height={64} /><Skeleton height={64} /></View>
          : !shown.length ? <Text variant="body" color={p.muted} center style={{ padding: 24 }}>{t("맞는 레시피가 없어요. 조건을 줄여 보세요.")}</Text> : shown.map((x) => (
            <Pressable key={x.code} onPress={() => pick(x.code, undefined, true)} accessibilityRole="button" style={[styles.row, { borderColor: p.line }]}>
              <FoodIcon type={x.main} />
              <View style={{ flex: 1 }}><Text variant="bodyBold">{countryName[x.code] ?? x.code}</Text><Text variant="caption" color={p.muted} numberOfLines={1}>{continentLabel[continentOf(x.code)]}, {x.top.title}</Text></View>
              <Text variant="body" color={p.muted}>{t("{n}개", { n: x.count.toLocaleString() })}</Text>
            </Pressable>
          ))}
        <View style={{ padding: 16, gap: 8 }}>
          <Pressable onPress={() => setGuide((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: guide }} style={{ minHeight: 48, flexDirection: "row", alignItems: "center", gap: 8 }}><Text variant="bodyBold">{t("지도 보는 법과 출처")}</Text><Ic name={guide ? "chevronUp" : "chevronDown"} size={16} /></Pressable>
          {guide ? (
            <>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>{FOOD_TYPES.map((x) => <View key={x} style={{ flexDirection: "row", alignItems: "center", gap: 6, width: "47%" }}><FoodIcon type={x} size={26} /><Text variant="caption">{foodTypeLabel[x]}</Text></View>)}</View>
              <Text variant="caption" color={p.muted}>{t("핀 그림은 그 나라에 가장 많은 음식 종류예요. 빨간 동그라미는 가까운 나라를 묶은 것이고, 숫자는 레시피 수예요.")}</Text>
              <Text variant="caption" color={p.muted}>{t("솥담에 공개된 레시피를 센 값이에요. 음식 종류는 레시피에 적힌 종류와 재료로 나눴고, 알 수 없는 것은 '그 밖의 요리'예요. 술처럼 어른만 보는 레시피는 세지 않아요.")}</Text>
              <Text variant="caption" color={p.muted}>{t("핀 자리는 나라와 지역의 대략 가운데예요. 국경 표시는 정치적 입장을 뜻하지 않아요.")}</Text>
              <TextButton label={`${t("지도 그림")}: Natural Earth (${t("퍼블릭 도메인")})`} onPress={() => Linking.openURL("https://www.naturalearthdata.com").catch(() => undefined)} />
              <TextButton label={t("레시피 출처")} onPress={() => router.push("/credits")} />
            </>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { position: "absolute", left: 0, right: 0, top: 0 },
  bar: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 20 },
  back: { width: 44, height: 44, borderRadius: 14, borderWidth: 1, borderColor: "#eceae6", backgroundColor: "#ffffff", alignItems: "center", justifyContent: "center" },
  dark: { minHeight: 42, borderRadius: 14, borderWidth: 1, borderColor: "#eceae6", paddingHorizontal: 15, justifyContent: "center", backgroundColor: "#ffffff" },
  input: { minHeight: 52, borderWidth: 1, borderRadius: 17, paddingHorizontal: 14, fontSize: 16, fontFamily: fonts.regular, backgroundColor: "#fff" },
  row: { flexDirection: "row", alignItems: "center", gap: 13, minHeight: 76, marginHorizontal: 20, marginBottom: 8, paddingHorizontal: 14, paddingVertical: 10, borderWidth: 1, borderRadius: 20 },
});

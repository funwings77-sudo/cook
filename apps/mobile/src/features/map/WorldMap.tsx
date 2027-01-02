import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { runOnJS, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming, type SharedValue } from "react-native-reanimated";
import { FOOD_PIN, emojiIcon, CONTINENT_VIEW, COUNTRY_PIN, MAP_H, MAP_W, baseScale, clampView, clusterSpots, countryName, fitView, homeView, mapLabels, mapSpots, shortCount, spotName, spotsBox, t, zoomView, type Continent, type FoodType, type MapCluster, type MapPin, type MapView } from "@sotdam/shared";
import { Ic } from "@/ui/Icon";
import { Text } from "@/ui/Text";
import { fonts } from "@/ui/theme";

/** 지도 그림 조각(tools/map/render_app.mjs). 앱에는 벡터 그림 도구가 없어 그림으로 깐다 */
const TILES: [number, number, number, number, number][] = [
  [0, 0, 251, 236, require("../../../assets/map/w00.webp")], [250, 0, 251, 236, require("../../../assets/map/w01.webp")],
  [500, 0, 251, 236, require("../../../assets/map/w02.webp")], [750, 0, 251, 236, require("../../../assets/map/w03.webp")],
  [0, 235, 251, 236, require("../../../assets/map/w10.webp")], [250, 235, 251, 236, require("../../../assets/map/w11.webp")],
  [500, 235, 251, 236, require("../../../assets/map/w12.webp")], [750, 235, 251, 236, require("../../../assets/map/w13.webp")],
];
/** 작은 나라가 모인 곳: 키웠을 때만 얹는 또렷한 그림 */
const DETAIL: [number, number, number, number, number][] = [
  [432, 48, 158, 112, require("../../../assets/map/d_europe.webp")], [770, 120, 125, 100, require("../../../assets/map/d_east.webp")],
  [730, 200, 150, 110, require("../../../assets/map/d_south.webp")], [225, 175, 115, 75, require("../../../assets/map/d_carib.webp")],
];
/** 음식 종류 아이콘 칸(회색 면 + 선 아이콘) */
export const FoodIcon = ({ type, size = 46 }: { type: FoodType; size?: number }) => (
  <View style={{ width: size, height: size, borderRadius: Math.round(size * 0.3), backgroundColor: "#f7f6f4", alignItems: "center", justifyContent: "center" }} accessible={false}><Ic name={emojiIcon(FOOD_PIN[type].emoji, "bowl")} size={Math.round(size * 0.46)} /></View>
);

export interface WorldMapHandle { flyCountry: (code: string) => void; flyContinent: (c: Continent | null) => void }

/** 세계 지도(앱): 한 손가락으로 끌고 두 손가락으로 키운다. 묶음은 손을 뗀 뒤 다시 나눈다 */
export function WorldMap({ pins, cont, sel, region, onPick, top = 0, ref }: {
  pins: MapPin[]; cont: Continent | null; sel: string | null; region: string | null; onPick: (code: string, region?: string) => void; top?: number; ref?: Ref<WorldMapHandle>;
}) {
  const reduce = useReducedMotion();
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [view, setView] = useState<MapView>({ k: 1, x: 0, y: 0 });
  const k = useSharedValue(1), x = useSharedValue(0), y = useSharedValue(0), start = useSharedValue({ k: 1, x: 0, y: 0, fx: 0, fy: 0 });
  const cur = useRef({ view, w: 0, h: 0, top });
  cur.current = { view, w: size.w, h: size.h, top };

  const settle = useCallback((v: MapView, ms = 0) => {
    const c = clampView(v, cur.current.w, cur.current.h);
    if (ms && !reduce) { k.value = withTiming(c.k, { duration: ms }); x.value = withTiming(c.x, { duration: ms }); y.value = withTiming(c.y, { duration: ms }); } else { k.value = c.k; x.value = c.x; y.value = c.y; }
    setView(c);
  }, [k, x, y, reduce]);
  const done = useCallback((a: number, b: number, c: number) => settle({ k: a, x: b, y: c }, 120), [settle]);
  useEffect(() => { if (size.w) settle(homeView(size.w, size.h, cur.current.top)); }, [size.w, size.h, settle]);
  useImperativeHandle(ref, () => ({
    flyCountry: (code) => {
      const p = COUNTRY_PIN[code], { w, h, view: v, top: tp } = cur.current; if (!p || !w) return;
      const z = Math.max(v.k, baseScale(w, h) * 5);
      settle({ k: z, x: w / 2 - p[0] * z, y: (h + tp) / 2 - p[1] * z }, 420);
    },
    flyContinent: (c) => { const { w, h, top: tp } = cur.current; if (w) settle(c ? fitView(CONTINENT_VIEW[c], w, h, 24, tp) : homeView(w, h, tp), 420); },
  }), [settle]);

  const gesture = useMemo(() => {
    // 세로로 훑는 손짓도 지도가 받는다(지도 밖 목록은 그대로 스크롤)
    const pan = Gesture.Pan().minDistance(4).averageTouches(true)
      .onChange((e) => { x.value += e.changeX; y.value += e.changeY; })
      .onEnd(() => { runOnJS(done)(k.value, x.value, y.value); });
    const pinch = Gesture.Pinch()
      .onStart((e) => { start.value = { k: k.value, x: x.value, y: y.value, fx: (e.focalX - x.value) / k.value, fy: (e.focalY - y.value) / k.value }; })
      .onChange((e) => { const n = Math.max(0.1, start.value.k * e.scale); k.value = n; x.value = e.focalX - start.value.fx * n; y.value = e.focalY - start.value.fy * n; })
      .onEnd(() => { runOnJS(done)(k.value, x.value, y.value); });
    return Gesture.Simultaneous(pan, pinch);
  }, [done, k, x, y, start]);

  const land = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { translateY: y.value }, { scale: k.value }] }));
  const base = size.w ? baseScale(size.w, size.h) : 1, zoomed = size.w > 0 && view.k > base * 6;
  const spots = useMemo(() => mapSpots(pins, cont, zoomed), [pins, cont, zoomed]);
  const clusters = useMemo(() => (size.w ? clusterSpots(spots, view, size.w, size.h, 42) : []), [spots, view, size]);
  const labels = useMemo(() => mapLabels(clusters, sel, region, view.k > base * 2.4), [clusters, sel, region, view.k, base]);

  function hit(c: MapCluster) {
    const { w, h, top: tp, view: v } = cur.current;
    if (c.items.length === 1 || v.k >= baseScale(w, h) * 55) return onPick(c.items[0].code, c.items[0].region);
    settle(fitView(spotsBox(c.items, 0.6), w, h, 130, tp), 420);
  }
  const zoom = (f: number) => settle(zoomView(cur.current.view, f, size.w / 2, size.h / 2, size.w, size.h), 220);

  return (
    <View style={styles.sea} onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      <GestureDetector gesture={gesture}>
        <View style={StyleSheet.absoluteFill} collapsable={false} accessibilityLabel={t("세계 레시피 지도. 끌어서 움직이고 키워서 보세요.")}>
          <Animated.View style={[styles.land, land]} pointerEvents="none">
            {[...TILES, ...(view.k > base * 3 ? DETAIL : [])].map(([a, b, w, h, src]) => <Image key={`${a}-${b}-${w}`} source={src} allowDownscaling={false} contentFit="fill" style={{ position: "absolute", left: a, top: b, width: w, height: h }} />)}
          </Animated.View>
          {clusters.map((c, i) => {
            const s = c.items[0], one = c.items.length === 1, n = c.items.reduce((a, it) => a + it.count, 0), places = new Set(c.items.map((it) => it.code)).size;
            const count = t("레시피 {n}개", { n: n.toLocaleString() });
            return <Pin key={s.key} x={x} y={y} k={k} cx={(c.x - view.x) / view.k} cy={(c.y - view.y) / view.k} type={one ? s.type : undefined} n={n} label={labels[i]}
              on={c.items.some((it) => it.code === sel && (!region || it.region === region))} onPress={() => hit(c)}
              a11y={one ? `${spotName(s)}, ${count}` : `${places > 1 ? t("나라 {n}곳 묶음", { n: places }) : countryName[s.code] ?? s.code}, ${count}`} />;
          })}
        </View>
      </GestureDetector>
      <View style={styles.tools}>
        <Tool label="+" a11y={t("지도 키우기")} onPress={() => zoom(1.8)} />
        <Tool label="−" a11y={t("지도 줄이기")} onPress={() => zoom(1 / 1.8)} />
        <Tool label={t("전체")} onPress={() => settle(homeView(size.w, size.h, top), 420)} small />
      </View>
    </View>
  );
}

function Pin({ x, y, k, cx, cy, type, n, label, on, onPress, a11y }: {
  x: SharedValue<number>; y: SharedValue<number>; k: SharedValue<number>; cx: number; cy: number; type?: FoodType; n: number; label?: string; on: boolean; onPress: () => void; a11y: string;
}) {
  const st = useAnimatedStyle(() => ({ transform: [{ translateX: cx * k.value + x.value - 60 }, { translateY: cy * k.value + y.value - 24 }] }), [cx, cy]);
  return (
    <Animated.View style={[styles.pin, st]} pointerEvents="box-none">
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={a11y} style={[styles.hit, on && styles.on]}>
        {type ? <View style={styles.dot}><Ic name={emojiIcon(FOOD_PIN[type].emoji, "bowl")} size={17} /></View> : <View style={styles.cluster}><Text variant="caption" style={{ fontFamily: fonts.semibold, fontSize: 14, lineHeight: 18 }} allowFontScaling={false}>{shortCount(n)}</Text></View>}
      </Pressable>
      {label ? <View style={styles.tag} pointerEvents="none"><Text variant="caption" numberOfLines={1} allowFontScaling={false} style={{ fontFamily: fonts.bold, fontSize: 12, lineHeight: 15 }}>{label}</Text></View> : null}
    </Animated.View>
  );
}

function Tool({ label, a11y, onPress, small }: { label: string; a11y?: string; onPress: () => void; small?: boolean }) {
  return <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={a11y ?? label} style={({ pressed }) => [styles.tool, pressed && { opacity: 0.8 }]}><Text variant="bodyBold" style={small ? { fontSize: 14 } : { fontSize: 22, lineHeight: 26 }}>{label}</Text></Pressable>;
}

const styles = StyleSheet.create({
  sea: { flex: 1, overflow: "hidden", backgroundColor: "#ffffff" },
  land: { position: "absolute", left: 0, top: 0, width: MAP_W, height: MAP_H, transformOrigin: "0 0" },
  pin: { position: "absolute", left: 0, top: 0, width: 120, alignItems: "center" },
  hit: { width: 48, height: 48, alignItems: "center", justifyContent: "center", borderRadius: 15 },
  on: { backgroundColor: "#fff5d9", borderWidth: 2, borderColor: "#f7be2b" },
  dot: { width: 34, height: 34, borderRadius: 17, backgroundColor: "#ffffff", borderWidth: 1, borderColor: "#eceae6", alignItems: "center", justifyContent: "center", boxShadow: "0 2px 6px rgba(27,26,24,0.16)" },
  cluster: { minWidth: 34, height: 28, paddingHorizontal: 9, borderRadius: 9, backgroundColor: "#ffffff", boxShadow: "0 2px 6px rgba(27,26,24,0.16)", alignItems: "center", justifyContent: "center" },
  tag: { marginTop: -5, borderRadius: 6, paddingHorizontal: 5, paddingVertical: 1, backgroundColor: "rgba(255,255,255,0.9)", maxWidth: 120 },
  tools: { position: "absolute", right: 12, bottom: 12, flexDirection: "row", gap: 6 },
  tool: { minWidth: 44, height: 44, paddingHorizontal: 12, borderRadius: 14, borderWidth: 1, borderColor: "#eceae6", backgroundColor: "#fff", alignItems: "center", justifyContent: "center" },
});

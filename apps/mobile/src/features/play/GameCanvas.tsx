import { memo, useEffect, useMemo, useRef, type ReactNode } from "react";
import { AccessibilityInfo, Pressable, View, type TextStyle as RNTextStyle, type ViewStyle } from "react-native";
import { Image } from "expo-image";
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, type SharedValue } from "react-native-reanimated";
import { skin } from "@sotdam/shared/games";
import type { BoxStyle, GameDish, GameNode, GameRun, Kid, TextStyle, VNode } from "@sotdam/shared/games";
import { Text } from "@/ui/Text";
import { fonts } from "@/ui/theme";
import { GAME_PNG } from "./art";

/** 놀이 명세(packages/shared/src/games)를 네이티브 화면으로 그린다. 웹 GameCanvas 와 같은 모양 */
type Fx = NonNullable<VNode["fx"]>;
const Box = Animated.createAnimatedComponent(View), Tap = Animated.createAnimatedComponent(Pressable);

/** "translateY(-3px) rotate(12deg)" → [{translateY:-3},{rotate:"12deg"}] (애니메이션 값은 글이 아니라 목록이어야 한다) */
export function moves(x: string): ViewStyle["transform"] {
  const out: Record<string, number | string>[] = [];
  for (const [, f, v] of x.matchAll(/(\w+)\(([^)]*)\)/g)) {
    const a = v.split(",").map((y) => y.trim());
    if (f === "translate") { out.push({ translateX: parseFloat(a[0]) }, { translateY: parseFloat(a[1] ?? "0") }); }
    else out.push({ [f]: f.startsWith("rotate") ? a[0] : parseFloat(a[0]) });
  }
  return out as unknown as ViewStyle["transform"];
}
const native = (raw: BoxStyle, button = false): ViewStyle => { const s = skin(raw, button); return (s.transform ? { ...s, transform: moves(s.transform) } : s) as ViewStyle; };
const FONT: Record<string, string> = { "400": fonts.regular, "600": fonts.semibold, "700": fonts.bold, "800": fonts.heavy };
const word = (raw: TextStyle): RNTextStyle => { const { fontWeight, ...s } = skin(raw); return { flexShrink: 1, maxWidth: "100%", lineHeight: Math.round((s.fontSize ?? 16) * 1.4), ...s, fontFamily: FONT[fontWeight ?? "400"] }; };

const FX: Record<Fx, object> = {
  pop: { animationName: { from: { transform: [{ scale: 0.7 }] }, to: { transform: [{ scale: 1 }] } }, animationDuration: 180, animationTimingFunction: "ease-out" },
  shake: { animationName: { "0%": { transform: [{ translateX: 0 }] }, "25%": { transform: [{ translateX: -6 }] }, "75%": { transform: [{ translateX: 6 }] }, "100%": { transform: [{ translateX: 0 }] } }, animationDuration: 220, animationIterationCount: 2 },
  wink: { animationName: { from: { opacity: 1 }, to: { opacity: 0.55 } }, animationDuration: 700, animationIterationCount: "infinite", animationDirection: "alternate" },
};
// 움직임 줄이기: 반짝임은 굵은 테두리로 바꾸고 나머지는 없앤다
const CALM_WINK: ViewStyle = { outlineColor: "#1B1A18", outlineWidth: 4, outlineStyle: "solid" };
const slide = (ms?: number) => (ms ? { transitionProperty: "all" as const, transitionDuration: ms, transitionTimingFunction: "ease-out" as const } : undefined);

interface Env { dishes: ReadonlyMap<string, GameDish>; run: GameRun; calm: boolean; live: SharedValue<Record<string, ViewStyle>>; press: (a: string, i: string) => void }

const Art = memo(function Art({ n, s }: { n: string; s: BoxStyle }) { return <Image source={GAME_PNG[n]} style={native(s) as object} contentFit="contain" transition={0} accessible={false} />; });
export const GameArt = ({ n, size }: { n: string; size: number }) => <Art n={n} s={{ width: size, height: size }} />;

/** 매 프레임 자리가 바뀌는 칸: 화면을 다시 그리지 않고 값만 바꾼다 */
function Live({ n, e }: { n: VNode; e: Env }) {
  const id = n.live!, { live } = e, first = useMemo(() => native(e.run.live(id)), [e.run, id]);
  const st = useAnimatedStyle(() => live.value[id] ?? first);
  return <Box style={[native(n.s), st]} accessible={!!n.label} accessibilityLabel={n.label} importantForAccessibility={n.hide ? "no-hide-descendants" : "auto"}>{many(n.c, e)}</Box>;
}
const fxOf = (fx: Fx | undefined, calm: boolean) => (!fx ? undefined : calm ? (fx === "wink" ? CALM_WINK : undefined) : FX[fx]);

function one(n: GameNode, key: number, e: Env): ReactNode {
  if (n.t === "x") return <Text key={key} style={word(n.s)}>{n.x}</Text>;
  if (n.t === "a") return <Art key={key} n={n.n} s={n.s} />;
  if (n.t === "p") {
    const src = e.dishes.get(n.d)?.photo ?? undefined, [i, c] = n.tile ?? [0, 1];
    const img = n.tile ? { position: "absolute" as const, width: `${c * 100}%` as const, height: `${c * 100}%` as const, left: `${-(i % c) * 100}%` as const, top: `${-Math.floor(i / c) * 100}%` as const }
      : { width: "100%" as const, height: "100%" as const, ...(n.zoom && n.zoom > 1 ? { transform: [{ scale: n.zoom }], transformOrigin: n.at ? `${n.at[0]}% ${n.at[1]}%` : "center" } : {}) };
    return <View key={key} style={[{ overflow: "hidden", backgroundColor: "#F7F6F4" }, native(n.s)]}><Image source={src} style={img} contentFit="cover" transition={0} accessible={!!n.label} accessibilityLabel={n.label} /></View>;
  }
  if (n.t === "b") return <Btn key={`${n.a}:${n.i}:${key}`} n={n} e={e} />;
  if (n.live) return <Live key={n.k ?? key} n={n} e={e} />;
  const a11y = { accessible: !!n.label || undefined, accessibilityLabel: n.label, importantForAccessibility: n.hide ? ("no-hide-descendants" as const) : ("auto" as const), accessibilityElementsHidden: n.hide };
  const extra = n.fx || n.tr ? [fxOf(n.fx, e.calm), e.calm ? undefined : slide(n.tr)] : null;
  return extra ? <Box key={n.k ?? key} style={[native(n.s), ...extra] as ViewStyle[]} {...a11y}>{many(n.c, e)}</Box> : <View key={n.k ?? key} style={native(n.s)} {...a11y}>{many(n.c, e)}</View>;
}
function Btn({ n, e }: { n: Extract<GameNode, { t: "b" }>; e: Env }) {
  // 움직임에 맞추는 놀이는 손이 닿는 순간, 나머지는 눌렀다 뗄 때. 화면 읽기 도구는 늘 onPress 로 온다
  const quick = !!e.run.def.tick, down = useRef(false), go = () => e.press(n.a, n.i);
  return (
    <Tap disabled={n.off} onPressIn={quick ? () => { down.current = true; go(); } : undefined} onPress={() => { if (down.current) down.current = false; else go(); }}
      accessibilityRole="button" accessibilityLabel={n.label} accessibilityState={{ disabled: !!n.off, selected: n.on }}
      style={[native(n.s, true), fxOf(n.fx, e.calm), e.calm ? undefined : slide(n.tr)] as ViewStyle[]}>{many(n.c, e)}</Tap>
  );
}
const many = (k: Kid[], e: Env): ReactNode => k.map((n, i) => (n ? one(n, i, e) : null));
/** 지금 화면에서 매 프레임 바뀌는 칸 이름들 */
const liveIds = (k: Kid[], out: string[] = []): string[] => { for (const n of k) if (n && (n.t === "v" || n.t === "b")) { if (n.t === "v" && n.live) out.push(n.live); liveIds(n.c, out); } return out; };

export function GameCanvas({ run, dishes, redraw, tick }: { run: GameRun; dishes: ReadonlyMap<string, GameDish>; redraw: () => void; tick: number }) {
  const calm = useReducedMotion(), live = useSharedValue<Record<string, ViewStyle>>({}), last = useRef(0), draw = useRef(redraw);
  draw.current = redraw;
  const v = run.view(), ids = liveIds([...v.body, ...(v.foot ?? [])]), idRef = useRef(ids);
  idRef.current = ids;
  const move = () => { if (idRef.current.length) live.value = Object.fromEntries(idRef.current.map((x) => [x, native(run.live(x))])); };
  useEffect(() => {
    move();
    if (!run.busy) return;
    let id = 0;
    last.current = performance.now();
    const loop = (now: number) => {
      const again = run.frame(now - last.current);
      last.current = now;
      if (again) { draw.current(); if (run.over || !run.busy) return; }
      move();
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run, tick]);
  useEffect(() => { if (v.msg) AccessibilityInfo.announceForAccessibility(v.msg); }, [v.msg]);

  const press = (a: string, i: string) => {
    const at = performance.now(), since = run.busy ? Math.max(0, at - last.current) : 0;
    last.current = Math.max(last.current, at);
    if (run.press(a, i, since)) draw.current();
  };
  const e: Env = { dishes, run, calm, live, press };
  return (
    <View style={{ gap: 12 }}>
      <View style={{ gap: 12 }}>{many(v.body, e)}</View>
      <View style={{ minHeight: 48, justifyContent: "center" }}><Text variant="bodyBold" center color="#1B1A18">{v.msg ?? ""}</Text></View>
      {v.foot ? <View style={{ gap: 8 }}>{many(v.foot, e)}</View> : null}
    </View>
  );
}

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, AppState, Linking, Share, StyleSheet, useWindowDimensions, View } from "react-native";
import { Image } from "expo-image";
import * as Crypto from "expo-crypto";
import { router, useLocalSearchParams } from "expo-router";
import { useReducedMotion } from "react-native-reanimated";
import { countryName, t, type PlayTray } from "@sotdam/shared";
import { doneOf, gameOf, gt, isWeekend, leaveRun, memOf, myBest, openRun, QUEST, questGame, sendDone, setMem, setSlow, slowOn, usedDishes, type AnyGame, type GameDish, type GameRun } from "@sotdam/shared/games";
import { flagEmoji } from "@/features/CountryRegionSheet";
import { GameCanvas } from "@/features/play/GameCanvas";
import { Tray } from "@/features/play/Tray";
import { api } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { guestKey } from "@/lib/play";
import { PLAY_URL, playStore, tellPlay, timeText, useGameLocale, usePlayStore } from "@/lib/playRoom";
import { useUser } from "@/lib/session";
import { useAsync } from "@/lib/useAsync";
import { PrimaryButton, SecondaryButton, TextButton } from "@/ui/Button";
import { Cover } from "@/ui/Cover";
import { Screen } from "@/ui/Screen";
import { EmptyState, ErrorState, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { usePalette } from "@/ui/theme";

const kst = () => new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10);

export default function PlayGame() {
  const { code, quest, dish } = useLocalSearchParams<{ code: string; quest?: string; dish?: string }>(), def = gameOf(code ?? "");
  if (!def) return <Screen back title={t("놀이방")}><EmptyState icon="game-controller-outline" title={t("다른 놀이를 골라 주세요.")} /></Screen>;
  return <Game key={`${code}:${quest ?? ""}`} def={def} quest={quest && /^[0-5]$/.test(quest) ? +quest : undefined} want={dish} />;
}

/** 놀이 한 판(웹 GameClient 와 같은 순서) */
function Game({ def, quest, want }: { def: AnyGame; quest?: number; want?: string }) {
  const p = usePalette(), code = def.code, l = useGameLocale(), stored = usePlayStore(), user = useUser(), calm = useReducedMotion();
  const q = useAsync(async () => api.play.dishes(await guestKey()), [user?.id], !!l);
  const dishes = useMemo(() => new Map((q.data ?? []).map((d) => [d.code, d])), [q.data]);
  const enough = !!q.data?.length && (!def.need || def.need(q.data)), okLang = l && (l === "ko" || !def.ko);
  const [run, setRun] = useState<GameRun | null>(null), [n, setN] = useState(0), [slow, setSlowUi] = useState(false);
  const cur = useRef<GameRun | null>(null), sent = useRef(""), helps = useRef(0);
  const redraw = useCallback(() => setN((x) => x + 1), []);

  const open = useCallback((fresh: boolean) => {
    const s = slowOn(playStore, calm), day = kst();
    const r = openRun(playStore, def, { dishes: [...dishes.values()], id: Crypto.randomUUID(), now: Date.now(), slow: s, calm, weekend: isWeekend(day), today: day, fresh, want });
    cur.current = r; helps.current = 0; setSlowUi(s); setRun(r);
    tellPlay(code, "start");
    const list = usedDishes(r.s, new Set(dishes.keys())).map((k) => dishes.get(k)?.photo).filter((x): x is string => !!x);
    if (list.length) void Image.prefetch(list);
  }, [code, def, dishes, want, calm]);
  useEffect(() => { cur.current = null; setRun(null); }, [l]); // 언어를 바꾸면 새 글로 다시 연다
  useEffect(() => { if (enough && okLang && stored && !cur.current) { tellPlay(code, "open"); open(false); } }, [enough, okLang, stored, open, code]);
  // 나가거나 앱을 내릴 때 하던 판을 남긴다(10분 안에 돌아오면 이어서)
  useEffect(() => {
    const keep = () => { if (cur.current) leaveRun(playStore, cur.current, Date.now()); };
    const sub = AppState.addEventListener("change", (s) => { if (s !== "active") keep(); });
    return () => { keep(); sub.remove(); };
  }, []);
  useEffect(() => {
    if (!run) return;
    if (run.c.helps > helps.current) { helps.current = run.c.helps; tellPlay(code, "help"); }
    const go = (run.s as { go?: unknown }).go; // 원정 지도에서 고른 곳
    if (code === "quest" && typeof go === "number" && go >= 0) { (run.s as { go: number }).go = -1; router.replace({ pathname: "/play-game", params: { code: questGame(go, l === "ko"), quest: String(go) } }); }
    if (code === "quest" && !Number(run.c.mem.at ?? 0) && run.c.mem.sent) delete run.c.mem.sent;
  }, [run, n, code, l]);

  const over = run?.over;
  const [best, setBest] = useState<string | null>(null), [tray, setTray] = useState<PlayTray | null>(null);
  useEffect(() => {
    if (!run || !over || sent.current === run.id) return;
    sent.current = run.id;
    haptic.success();
    AccessibilityInfo.announceForAccessibility(over.text);
    setBest(myBest(playStore, run));
    leaveRun(playStore, run, Date.now());
    void (async () => {
      const now = new Date(), g = await guestKey();
      if (quest !== undefined) {
        const m = memOf(playStore, "quest"), at = Math.max(Number(m.at ?? 0), quest + 1), last = quest === QUEST.length - 1 && !m.sent;
        setMem(playStore, "quest", { ...m, at, ...(last ? { sent: true } : {}) });
        if (last) await sendDone(playStore, api.play.finish, { game: "quest", b: { ...doneOf(run, now, g), id: Crypto.randomUUID(), score: undefined } });
      }
      const r = await sendDone(playStore, api.play.finish, { game: code, b: doneOf(run, now, g) });
      if (r) setTray(r.tray);
    })();
  }, [run, over, code, quest]);

  const turn = () => { const on = !slow; setSlow(playStore, on); setSlowUi(on); if (run) run.c.env.slow = on; };
  const title = l ? gt(def.title) : def.title, v = run && !over ? run.view() : null, d = over ? dishes.get(over.dish) : undefined;
  const room = <PrimaryButton label={t("놀이방으로")} onPress={() => router.replace("/play")} />;

  if (l === false || (l && !okLang)) return <Screen back title={t("놀이방")}><EmptyState icon="game-controller-outline" title={t("이 놀이는 아직 이 언어로 준비하지 못했어요")} body={t("다른 놀이를 골라 주세요.")} action={room} /></Screen>;
  return (
    <Screen key={over ? "over" : "play"} back title={title}>
      {over && run && d ? <Result run={run} dish={d} best={best} tray={tray} quest={quest} again={() => { tellPlay(code, "again"); setTray(null); open(true); }} />
        : !run ? q.error && !q.data ? <ErrorState error={q.error} onRetry={q.reload} /> : q.data && !enough ? <EmptyState icon="restaurant-outline" title={t("지금은 이 놀이에 낼 요리가 모자라요")} body={t("못 먹는 재료가 든 요리를 빼면 남는 것이 적을 수 있어요. 다른 놀이를 골라 주세요.")} action={room} /> : <Skeleton height={520} radius={24} />
          : (
            <>
              <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
                <Text variant="body" color={p.muted} style={{ flex: 1 }}>{gt(def.desc)}</Text>
                {v?.count ? <View style={styles.count}><Text variant="bodyBold" color="#1f1810">{v.count}</Text></View> : null}
              </View>
              <GameCanvas run={run} dishes={dishes} redraw={redraw} tick={n} />
              {def.timing ? <SecondaryButton label={slow ? t("보통 빠르기로") : t("천천히 하기")} onPress={turn} /> : null}
              <Text variant="caption" center color={p.muted}>{gt(def.help)}</Text>
            </>
          )}
    </Screen>
  );
}

/** 공통 결과: 사진 → 나라 · 시간 → 결과 한 문장 → 소개 → 이 요리 만들기 → 한 판 더 · 공유 → 출처 */
function Result({ run, dish: d, best, tray, quest, again }: { run: GameRun; dish: GameDish; best: string | null; tray: PlayTray | null; quest?: number; again: () => void }) {
  const p = usePalette(), over = run.over!, code = run.def.code, name = gt(d.name), pc = d.photoCredit, { height } = useWindowDimensions(), high = Math.round(height * 0.36);
  const share = async () => {
    const r = await Share.share({ message: `${t("솥담 놀이방")} · ${gt(run.def.title)}\n${over.share}\n${PLAY_URL}` }).catch(() => null);
    if (r?.action === Share.sharedAction) tellPlay(code, "share");
  };
  const link = (u?: string | null) => () => void (u && Linking.openURL(u).catch(() => undefined));
  return (
    <View style={{ gap: 10 }}>
      <View style={{ alignItems: "center" }}><Cover uri={d.photo ?? undefined} category="COOKING" style={{ width: "100%", maxWidth: Math.round((high * 4) / 3), aspectRatio: 4 / 3 }} rounded={24} /></View>
      <Text variant="bodyBold" color={p.muted}>{flagEmoji(d.country)} {countryName[d.country] ?? d.country} · {timeText(d.minutes)}</Text>
      <Text variant="title" accessibilityRole="header">{over.text}</Text>
      {best ? <View style={styles.best}><Text variant="bodyBold" color="#1f1810">{best}</Text></View> : null}
      {over.line ? <Text variant="body">{over.line}</Text> : null}
      <Text variant="body">{name} · {gt(d.intro)}</Text>
      <PrimaryButton large label={t("이 요리 만들기")} onPress={() => { tellPlay(code, "to_recipe", run.id); router.push({ pathname: "/recipe/[id]", params: { id: String(d.recipeId) } }); }} />
      <View style={{ flexDirection: "row", gap: 8 }}>
        {quest !== undefined ? <SecondaryButton label={t("지도로 돌아가기")} onPress={() => router.replace({ pathname: "/play-game", params: { code: "quest" } })} style={{ flex: 1 }} /> : <SecondaryButton label={t("한 판 더")} onPress={again} style={{ flex: 1 }} />}
        <SecondaryButton label={t("결과 공유")} icon="share-outline" onPress={share} style={{ flex: 1 }} />
      </View>
      {d.source ? <Text variant="caption" color={p.muted}>{t("레시피 출처: {name}", { name: d.source.name ?? "" })} · {d.source.license}</Text> : null}
      {d.source?.url ? <TextButton label={t("원문 보기")} onPress={link(d.source.url)} /> : null}
      {pc ? <Text variant="caption" color={p.muted} onPress={pc.url ? link(pc.url) : undefined} accessibilityRole={pc.url ? "link" : undefined}>{t("사진")}: {pc.author || t("출처")} · {pc.license} · {t("화면에 맞게 잘랐어요")}</Text> : null}
      {tray ? <Tray tray={tray} /> : null}
      <SecondaryButton label={t("다른 놀이 고르기")} onPress={() => router.dismissTo("/play")} />
    </View>
  );
}
const styles = StyleSheet.create({
  count: { backgroundColor: "#f4ede2", borderRadius: 16, paddingHorizontal: 12, paddingVertical: 4 },
  best: { alignSelf: "flex-start", backgroundColor: "#fff3d1", borderRadius: 14, paddingHorizontal: 12, paddingVertical: 4 },
});

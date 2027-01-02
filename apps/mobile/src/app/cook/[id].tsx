import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, BackHandler, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useKeepAwake } from "expo-keep-awake";
import { useVideoPlayer, VideoView } from "expo-video";
import * as Speech from "expo-speech";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ic, Ionicons } from "@/ui/Icon";
import { LOCALES, bodyLanguage, languageName, color, countryLanguage, doneCaption, getLocale, intlLocale, isAppLocale, showsAsWritten, originalText, safetyLabel, cardText, cookAmount, cookPlace, cookPlan, sentencesOf, t, type RecipeDetail, type RecipeText, type SafetyTag, type IconKey } from "@sotdam/shared";
import { api } from "@/lib/api";
import { track } from "@/lib/events";
import { haptic } from "@/lib/haptics";
import { cancelNotification, scheduleTimer } from "@/lib/notifications";
import { addCooked, clearProgress, loadRecipe, progressStore, saveProgress } from "@/lib/offline";
import { setPrefs, usePrefs } from "@/lib/prefs";
import { useAsync } from "@/lib/useAsync";
import { requestVoicePermission, useVoiceCommands, voiceAvailable, type VoiceCommand } from "@/lib/voice";
import { Checklist } from "@/ui/Checklist";
import { Cover } from "@/ui/Cover";
import { FadeIn } from "@/ui/FadeIn";
import { goBack } from "@/ui/V5";
import { Sheet } from "@/ui/Sheet";
import { CookFoods, CookLines, CookRefs, CookTools, PlanCard, cardTitle } from "@/ui/CookCards";
import { StepPhoto } from "@/ui/StepPhoto";
import { StepFacts, StepScenePanels } from "@/ui/StepScene";
import { Completion } from "@/features/cook/Completion";
import { TimerChip, TimerRing, timerClock, timerText, type RunningTimer } from "@/features/cook/TimerChip";
import { PrimaryButton, SecondaryButton } from "@/ui/Button";
import { ErrorState, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { space } from "@/ui/theme";

const GUARDED: SafetyTag[] = ["FIRE", "KNIFE", "HOT"];

export default function CookScreen() {
  const { id } = useLocalSearchParams<{ id: string; servings?: string; resume?: string }>();
  const res = useAsync(() => loadRecipe(id, (x) => api.recipes.get(x)), [id]);
  const r = res.data?.detail;
  const insets = useSafeAreaInsets();

  if (!r) {
    return (
      <View style={[styles.root, { paddingTop: insets.top + 16, paddingHorizontal: space.screenX, gap: 12 }]}>
        <StatusBar style="dark" />
        <ExitButton onPress={() => goBack()} />
        {res.loading ? <Skeleton height={200} /> : <ErrorState error={res.error} onRetry={res.reload} />}
      </View>
    );
  }
  if (r.locked) {
    return (
      <View style={[styles.root, { paddingTop: insets.top + 16, paddingHorizontal: space.screenX, gap: 16 }]}>
        <StatusBar style="dark" />
        <ExitButton onPress={() => goBack()} />
        <Text variant="title" color={color.cookText}>
          {t("이 레시피는 잠겨 있어요")}
        </Text>
        <Text variant="body" color={color.cookMuted}>
          {t("레시피 화면에서 잠금을 풀면 요리 모드로 끝까지 따라 할 수 있어요.")}
        </Text>
        <PrimaryButton label={t("레시피로 돌아가기")} onPress={() => goBack()} />
      </View>
    );
  }
  return <CookMode r={r} />;
}

const SAFETY_ICON: Record<SafetyTag, IconKey> = { KNIFE: "knife", FIRE: "flame", HOT: "thermometer", RAW_MEAT: "soap", ALCOHOL: "shield" };

function ExitButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={t("요리 그만하기")} style={styles.exit} hitSlop={6}>
      <Ionicons name="close" size={20} color={color.cookText} />
    </Pressable>
  );
}

function CookMode({ r }: { r: RecipeDetail }) {
  useKeepAwake();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ servings?: string }>();
  const guardian = usePrefs((s) => s.guardian);
  // 두 언어로 보기(2026-12-07 사용자 요청): 고른 화면 언어 + 요리 나라 말. 한국어는 본문 그대로, 다른 말은 서버의 AI 번역(저장본)
  const uiLang = getLocale();
  const bodyLang = bodyLanguage(r); // 번역하지 않은 원문 레시피면 그 원문의 말
  const raw = bodyLang !== "ko";
  const homeLang = raw ? bodyLang : countryLanguage(r.country, r.original?.language);
  const homeOriginal = useMemo(() => originalText(r, homeLang), [r, homeLang]);
  const [texts, setTexts] = useState<Record<string, RecipeText | "error">>(() => (homeOriginal ? { [homeLang]: homeOriginal } : {}));
  const sourceOf = (l: string) => { const x = texts[l]; return x && x !== "error" ? x.source : undefined; };
  const homeReady = !raw && homeLang !== uiLang && (homeLang === "ko" || !!sourceOf(homeLang)); // 요리 나라 말 글이 있을 때만 고르게 한다
  // 한 화면에 한 동작: 재료 재기 → 손질 → 양념 → 조리(DESIGN §22). 단계 글은 그대로 두고 화면에서만 나눈다
  const uiTx = texts[uiLang];
  const cards = useMemo(() => cookPlan(r, {
    asWritten: showsAsWritten(r), // 실물 레시피 · 사람이 단계 사진을 올린 레시피는 적힌 단계 그대로(DESIGN §22.1)
    sentenceCounts: raw || uiLang === "ko" || uiTx === "error" ? undefined : r.steps.map((_, i) => (uiTx ? sentencesOf(uiTx.steps[i]?.text ?? "").length : undefined)),
  }), [r, raw, uiLang, uiTx]);
  const total = cards.length;
  // 자리는 화면 이름으로 기억한다(번역이 늦게 와서 화면 수가 바뀌어도 그 단계에 머문다)
  const [place, setPlace] = useState(() => cards[cookPlace(cards, progressStore.get()[String(r.id)], r.steps.length)]?.id ?? "");
  const step = useMemo(() => {
    const at = cards.findIndex((c) => c.id === place);
    if (at >= 0) return at;
    const m = place.match(/^s(\d+)\./);
    return m ? Math.max(0, cards.findIndex((c) => c.stepIndex === Number(m[1]))) : 0;
  }, [cards, place]);
  const ratio = params.servings && r.servings && Number(params.servings) > 0 ? Number(params.servings) / r.servings : 1;
  const [got, setGot] = useState<Set<number>>(() => new Set()); // 꺼내 놓은 재료
  const toggleGot = (i: number) => setGot((old) => { const n = new Set(old); if (!n.delete(i)) n.add(i); return n; });
  const [finished, setFinished] = useState(false);
  const [timers, setTimers] = useState<RunningTimer[]>([]);
  const [confirmed, setConfirmed] = useState<Record<number, boolean>>({});
  const [speaking, setSpeaking] = useState(false);
  const [voiceOn, setVoiceOn] = useState(false);
  const [voiceMsg, setVoiceMsg] = useState<string | null>(null);
  const [drawer, setDrawer] = useState(false);
  const canVoice = useMemo(() => voiceAvailable(), []);
  const timersRef = useRef(timers);
  timersRef.current = timers;
  const card = cards[step];
  const s = card?.step;
  // 단계 그림: 사진이 없는 단계도 무엇을 어떻게 하는지 보이게(완성 사진만 되풀이하지 않는다 — DESIGN §21)
  const scene = card?.scene ?? null;

  // 시작 이벤트 1번
  useEffect(() => {
    track(r.id, "COOK_START", { step: Math.max(0, card?.stepIndex ?? 0) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r.id]);

  // 진행 저장(홈 '이어서 하기')
  useEffect(() => {
    if (finished) return;
    saveProgress({ recipeId: r.id, title: r.title, coverUrl: r.coverUrl, step, total, servings: params.servings ? Number(params.servings) : undefined });
  }, [step, finished, r, total, params.servings]);

  // 화면을 떠나면 읽기 멈춤. 타이머 알림은 앱이 뒤로 가도 울리도록 남겨 둔다.
  useEffect(() => () => void Speech.stop(), []);

  const confirmExit = useCallback(() => {
    Alert.alert(t("요리를 그만할까요?"), t("지금 단계까지 저장해 둘게요. 홈에서 '이어서 하기'로 돌아와요."), [
      { text: t("계속 요리"), style: "cancel" },
      {
        text: t("그만하기"),
        style: "destructive",
        onPress: () => {
          timersRef.current.forEach((tm) => cancelNotification(tm.notifId));
          goBack();
        },
      },
    ]);
    return true;
  }, []);

  // Android 뒤로 가기 → 확인
  useEffect(() => {
    if (finished) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", confirmExit);
    return () => sub.remove();
  }, [confirmExit, finished]);

  const speak = (text: string, lang = "ko") => {
    Speech.stop();
    setSpeaking(true);
    const end = () => setSpeaking(false);
    Speech.speak(text, { language: isAppLocale(lang) ? intlLocale(lang) : lang, rate: 0.95, onDone: end, onStopped: end, onError: end });
  };

  useEffect(() => {
    if (r.locked) return;
    for (const l of new Set([uiLang, homeLang])) {
      if (raw || l === "ko" || (l !== uiLang && homeOriginal)) continue; // 요리 나라 말은 원문이 있으면 번역을 부르지 않는다
      api.recipes.text(r.id, l).then((x) => setTexts((m) => ({ ...m, [l]: x })), () => setTexts((m) => (m[l] ? m : { ...m, [l]: "error" })));
    }
  }, [r.id, r.locked, raw, uiLang, homeLang, homeOriginal]);
  const stepIn = (l: string, i: number): { text: string; needs: string[] } | undefined => {
    const c = cards[i];
    if (!c) return undefined;
    if (c.kind !== "STEP") return l === uiLang ? { text: t(c.step.text), needs: [] } : undefined;
    if (l === bodyLang) return { text: c.step.text, needs: c.step.needs };
    const tx = texts[l];
    const had = tx && tx !== "error" ? tx.steps[c.stepIndex] : undefined;
    const text = cardText(c, had?.text);
    return had && text ? { text, needs: c.part === 0 ? had.needs : [] } : undefined;
  };
  const nameOf = (i: number) => (uiTx && uiTx !== "error" ? uiTx.ingredients?.[i]?.name : undefined);
  const langName = (l: string) => LOCALES.find((x) => x.code === l)?.name ?? l;
  const voiceLang = usePrefs((p) => p.cookVoiceLang ?? "ui");
  const stopSpeaking = () => {
    Speech.stop();
    setSpeaking(false);
  };

  const go = (next: number) => {
    stopSpeaking();
    haptic.step();
    setPlace(cards[next]?.id ?? "");
  };

  const finish = () => {
    stopSpeaking();
    setVoiceOn(false);
    track(r.id, "COOK_COMPLETE", { step: r.steps.length });
    clearProgress(r.id);
    addCooked({ recipeId: r.id, title: r.title, at: new Date().toISOString() });
    timersRef.current.forEach((tm) => cancelNotification(tm.notifId));
    setTimers([]);
    setFinished(true);
  };

  const startTimer = async () => {
    if (!s?.timerSeconds) return;
    const label = s.timerLabel || t("{n}단계 타이머", { n: s.order });
    const key = `${s.order}-${Date.now()}`;
    const endsAt = Date.now() + s.timerSeconds * 1000;
    haptic.tap();
    setTimers((l) => [...l, { key, label, endsAt, total: s.timerSeconds!, notifId: null }]);
    const notifId = await scheduleTimer(label, s.timerSeconds, r.title);
    setTimers((l) => l.map((tm) => (tm.key === key ? { ...tm, notifId } : tm)));
  };
  const removeTimer = useCallback((key: string) => {
    setTimers((l) => {
      const tm = l.find((x) => x.key === key);
      cancelNotification(tm?.notifId);
      return l.filter((x) => x.key !== key);
    });
  }, []);

  // 음성 명령: "다음" · "이전/다시" · "타이머" · "멈춰/정지" · "읽어 줘". TTS가 말하는 동안은 듣지 않는다.
  const onVoice = (c: VoiceCommand) => {
    haptic.tap();
    if (c === "next") return needsGuard ? undefined : step === total - 1 ? finish() : go(step + 1);
    if (c === "prev") return step > 0 ? go(step - 1) : undefined;
    if (c === "timer") return startTimer();
    if (c === "stop") return stopSpeaking();
    if (c === "read" && s) return speakStep();
  };
  const { listening } = useVoiceCommands(voiceOn, speaking, onVoice);
  const toggleVoice = async () => {
    if (voiceOn) return setVoiceOn(false);
    if (!(await requestVoicePermission())) return setVoiceMsg(t("마이크 권한이 있어야 말로 넘길 수 있어요."));
    setVoiceMsg(null);
    setVoiceOn(true);
  };

  const needsGuard = guardian && !!s && s.safety.some((tm) => GUARDED.includes(tm)) && !confirmed[step];
  const safety = useMemo(() => (s ? s.safety.map((tm) => safetyLabel[tm]) : []), [s]);

  // 읽을 말: 단계 번호 · 주의 · 할 일 · 준비할 것 · 타이머 · 마지막 단계
  // 읽는 언어: 요리 나라 말을 고르면 그 말의 단계 글·준비물만, 아니면 화면 언어로(번역이 아직 없으면 한국어 본문)
  const stepSpeech = (): [string, string] => {
    if (!s) return ["", "ko"];
    if (voiceLang === "home" && homeLang !== uiLang) {
      const h = stepIn(homeLang, step);
      if (h) return [[h.text, h.needs.join(", ")].filter(Boolean).join(". "), homeLang];
    }
    // 안내 문구(t())는 화면 언어로 나오므로, 읽는 글도 화면 언어일 때만 붙인다(웹 요리 모드와 같게).
    // 화면 언어 번역이 아직 없으면 한국어 본문만 한국어 목소리로 읽는다(말이 섞이지 않게).
    const u = stepIn(uiLang, step);
    if (!u) return [[s.text, s.needs.join(", ")].filter(Boolean).join(". "), bodyLang];
    const parts = [`${cardTitle(card)}.`];
    if (safety.length) parts.push(`${safety.join(". ")}.`);
    parts.push(u.text);
    if (card.kind === "GATHER" || card.kind === "SEASON") parts.push(card.items.map((x) => `${nameOf(x.index) ?? x.food.name} ${cookAmount(r.ingredients[x.index], ratio).main}`).join(", ") + ".");
    parts.push(...card.lines.map((x) => t(x.key, x.vars)));
    if (u.needs.length) parts.push(t("준비할 것은 {needs}이에요.", { needs: u.needs.join(", ") }));
    if (s.timerSeconds) parts.push(t("{label} {time}. 타이머라고 말하거나 버튼을 누르면 시작해요.", { label: s.timerLabel || t("타이머"), time: formatDur(s.timerSeconds) }));
    if (step === total - 1) parts.push(t("마지막 단계예요."));
    return [parts.join(" "), uiLang];
  };
  const speakStep = () => { const [txt, lang] = stepSpeech(); speak(txt, lang); };
  // 자동 읽기: 단계가 바뀌면(보호자 확인이 끝난 뒤) 소리 내어 읽는다. 읽는 동안 음성 명령은 잠시 쉰다.
  const autoRead = usePrefs((p) => !!p.autoRead);
  useEffect(() => {
    if (!autoRead || finished || !s || needsGuard) return;
    const tm = setTimeout(speakStep, 350);
    return () => clearTimeout(tm);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoRead, step, needsGuard, finished, voiceLang]);
  const toggleAutoRead = () => {
    if (autoRead) stopSpeaking();
    setPrefs({ autoRead: !autoRead });
  };

  if (finished) {
    return (
      <>
        <StatusBar style="dark" />
        <Completion r={r} />
      </>
    );
  }
  if (!s) return null;
  // 크게: 화면 언어(번역이 아직 없으면 한국어 본문) · 작게: 요리 나라 말(화면 언어와 다를 때)
  const uiText = stepIn(uiLang, step);
  const primary = uiText ? { lang: uiLang, ...uiText } : { lang: bodyLang, text: s.text, needs: s.needs };
  // 안내는 고른 화면 언어의 글이 없을 때만(요리 나라 말은 없으면 조용히 뺀다). AI 번역을 보여 줄 때는 꼭 밝힌다
  const langNote = raw ? (uiLang === bodyLang ? null : t("아직 번역하지 않은 원문이에요({lang})", { lang: languageName(bodyLang) }))
    : texts[uiLang] === "error" ? t("{lang} 글을 불러오지 못했어요. 한국어로만 보여 드려요.", { lang: langName(uiLang) })
    : uiLang !== "ko" && !texts[uiLang] ? t("다른 언어 글을 준비하는 중이에요…")
    : [uiLang, homeLang].some((l) => sourceOf(l) === "AI") ? t("한국어가 아닌 글은 AI 번역이에요.") : null;
  const homeText = homeLang !== primary.lang ? stepIn(homeLang, step) : undefined;
  const secondary = homeText ? { lang: homeLang, ...homeText } : undefined;

  return (
    <View style={[styles.root, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 12 }]}>
      <StatusBar style="dark" />
      {/* 진행 조각 */}
      <View style={styles.topRow}>
        <ExitButton onPress={confirmExit} />
        <View style={[styles.segments, total > 16 && { gap: 1 }]} accessibilityLabel={t("{total}단계 중 {n}단계", { total, n: step + 1 })}>
          {cards.map((_, i) => (
            <View key={i} style={[styles.segment, { backgroundColor: i <= step ? color.saffron : color.cookLine }]} />
          ))}
        </View>
        <Pressable
          onPress={toggleAutoRead}
          accessibilityRole="switch"
          accessibilityState={{ checked: autoRead }}
          accessibilityLabel={t("단계 자동으로 읽기")}
          style={[styles.exit, autoRead && styles.exitOn]}
        >
          <Ionicons name="volume-high" size={19} color={color.cookText} />
        </Pressable>
        {canVoice ? (
          <Pressable
            onPress={toggleVoice}
            accessibilityRole="switch"
            accessibilityState={{ checked: voiceOn }}
            accessibilityLabel={t("음성 명령")}
            style={[styles.exit, voiceOn && styles.exitOn]}
          >
            <Ionicons name="mic" size={19} color={color.cookText} />
          </Pressable>
        ) : null}
      </View>
      <Text variant="caption" color={color.cookMuted} style={styles.count}>{t("{total}단계 중 {n}단계", { total, n: step + 1 })}</Text>
      {voiceOn || voiceMsg ? (
        <Text variant="caption" color={color.cookMuted} style={styles.voiceHint} accessibilityLiveRegion="polite">
          {voiceMsg ?? (speaking ? t("읽는 동안은 잠시 안 들어요") : listening ? t("듣고 있어요 — \"다음\", \"이전\", \"타이머\", \"읽어 줘\"") : t("마이크를 준비하고 있어요"))}
        </Text>
      ) : null}

      {timers.length ? (
        <View style={styles.timers}>
          {timers.map((tm) => (
            <TimerChip key={tm.key} t={tm} onRemove={removeTimer} />
          ))}
        </View>
      ) : null}

      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.body}>
        {safety.length ? (
          <View style={styles.safety} accessibilityRole="alert">
            {s.safety.map((tag) => (
              <View key={tag} style={styles.safetyRow}>
                <View style={{ marginTop: 3 }}><Ic name={SAFETY_ICON[tag]} size={17} color="#80590a" /></View>
                <Text variant="body" style={{ flex: 1, lineHeight: 22 }}>{safetyLabel[tag]}</Text>
              </View>
            ))}
          </View>
        ) : null}

        {needsGuard ? (
          <View style={styles.guard}>
            <Text variant="cookStep" color={color.cookText}>
              {t("어른이 옆에 있나요?")}
            </Text>
            <Text variant="body" color={color.cookMuted}>
              {t("이 단계는 {what}을 써요. 어른과 함께 해요.", { what: s.safety.includes("FIRE") ? t("불") : s.safety.includes("KNIFE") ? t("칼") : t("뜨거운 것") })}
            </Text>
            <PrimaryButton label={t("네, 옆에 있어요")} accent={false} onPress={() => setConfirmed((c) => ({ ...c, [step]: true }))} />
          </View>
        ) : (
          <>
            <View style={styles.stage}><Text variant="caption" color={color.cookText}>{cardTitle(card)}</Text></View>
            {/* 단계 사진·영상이 있으면 그것, 없으면 할 일을 그린 단계 그림(실물 레시피는 그림 없이 글만. 완성 사진은 마지막 단계에서만) */}
            {card.kind !== "STEP" ? null : !s.imageUrl && !s.loopVideoUrl ? (scene ? <StepScenePanels scene={scene} /> : null) : s.imageUrl && !s.loopVideoUrl ? (
              <StepPhoto key={s.imageUrl} uri={s.imageUrl} label={t("{n}단계 사진", { n: card.stepIndex + 1 })} category={r.category} dish={r}
                caption={s.imageUrl.endsWith("#ai") ? t("AI로 만든 그림") : undefined} />
            ) : (
            <View style={styles.visual}>
              <Cover uri={s.imageUrl || r.coverUrl} category={r.category} dish={r} emojiSize={44} style={StyleSheet.absoluteFill} />
              {/* 단계 영상(크리에이터 영상 또는 AI 영상)이 있으면 사진 위에서 소리 없이 반복 */}
              {s.loopVideoUrl ? <StepLoop key={s.loopVideoUrl} url={s.loopVideoUrl} label={t("{n}단계 영상", { n: card.stepIndex + 1 })} /> : null}
              {s.loopVideoUrl?.endsWith("#ai") ? (
                <View style={styles.visualTag}>
                  <Text variant="caption" color="#fff">{t("AI로 만든 영상")}</Text>
                </View>
              ) : null}
            </View>
            )}
            <FadeIn key={step}>
              <Text variant="cookStep" color={color.cookText} accessibilityRole="header">
                {primary.text}
              </Text>
              {secondary ? (
                <View style={styles.second}>
                  <Text variant="caption" color={color.cookMuted}>
                    {langName(secondary.lang)}{secondary.lang === homeLang ? ", " + t("요리 나라 말") : ""}{sourceOf(secondary.lang) === "ORIGINAL" ? ", " + t("원문") : ""}
                  </Text>
                  <Text variant="body" color={color.cookMuted} style={{ fontSize: 17, lineHeight: 26 }}>{secondary.text}</Text>
                </View>
              ) : null}
              {langNote && !r.locked && card.kind === "STEP" ? (
                <Text variant="caption" color={color.cookMuted} style={{ marginTop: space.unit }}>{langNote}</Text>
              ) : null}
            </FadeIn>
            {/* 원문 레시피는 재료 사전으로 알레르기를 확인하지 못한다 — 재료를 꺼내는 첫 화면에서 알린다 */}
            {raw && step === 0 ? (
              <View style={[styles.needs, { backgroundColor: "#fff5d9" }]}>
                <Text variant="body" color={color.cookText} style={{ lineHeight: 22 }}>{t("알레르기 재료를 확인하지 못했어요. 재료를 꼭 직접 확인해 주세요.")}</Text>
              </View>
            ) : null}

            {s.timerSeconds ? (
              <Pressable onPress={startTimer} accessibilityRole="button" accessibilityLabel={`${s.timerLabel || t("타이머")} ${formatDur(s.timerSeconds)}, ${t("타이머 시작")}`} style={({ pressed }) => [styles.timer, { opacity: pressed ? 0.8 : 1 }]}>
                <TimerRing left={1} />
                <View style={{ flex: 1 }}>
                  <Text variant="caption" color={color.cookMuted}>{s.timerLabel || t("타이머")}</Text>
                  <Text style={timerText}>{timerClock(s.timerSeconds * 1000)}</Text>
                </View>
                <View style={styles.play}><Ic name="play" size={19} color="#ffffff" /></View>
              </Pressable>
            ) : null}

            {scene ? <StepFacts scene={scene} korean={uiLang === "ko"} /> : null}
            {card.kind === "STEP" ? (
              <>
                <CookRefs refs={card.refs} textOf={(n) => (uiLang === "ko" ? r.steps[n - 1]?.text : uiTx && uiTx !== "error" ? uiTx.steps[n - 1]?.text : undefined)} />
                <CookFoods foods={card.foods} ingredients={r.ingredients} ratio={ratio} nameOf={nameOf} />
                <CookLines lines={card.lines} title={t("이렇게 해요")} />
                <CookTools tools={card.tools} />
              </>
            ) : (
              <PlanCard card={card} ingredients={r.ingredients} ratio={ratio} korean={uiLang === "ko"} nameOf={nameOf} checked={got} onCheck={toggleGot} />
            )}

            {s.needs.length ? (
              <View style={styles.needs}>
                <Text variant="caption" color={color.cookMuted}>
                  {t("이 단계에 필요한 것")}
                </Text>
                <Text variant="bodyBold" color={color.cookText}>
                  {s.needs.map((n, i) => primary.needs[i] ?? n).join(", ")}
                </Text>
                {secondary && secondary.needs.length === s.needs.length ? (
                  <Text variant="caption" color={color.cookMuted}>{secondary.needs.join(", ")}</Text>
                ) : null}
              </View>
            ) : null}

            {homeReady ? (
              <View style={styles.voiceLangs} accessibilityRole="radiogroup" accessibilityLabel={t("읽는 언어")}>
                <Text variant="caption" color={color.cookMuted}>{t("읽는 언어")}</Text>
                {([["ui", uiLang], ["home", homeLang]] as const).map(([k, l]) => (
                  <Pressable key={k} onPress={() => setPrefs({ cookVoiceLang: k })} accessibilityRole="radio" accessibilityState={{ checked: voiceLang === k }}
                    style={[styles.langChip, voiceLang === k && styles.exitOn]}>
                    <Text variant={voiceLang === k ? "bodyBold" : "body"} style={{ fontSize: 15, lineHeight: 20 }}>
                      {langName(l)}{k === "home" ? ", " + t("요리 나라 말") : ""}
                    </Text>
                  </Pressable>
                ))}
              </View>
            ) : null}

            <View style={styles.tools}>
              <SecondaryButton
                label={speaking ? t("그만 읽기") : t("읽어 주기")}
                icon={speaking ? "stop-circle-outline" : "volume-high-outline"}
                onPress={() => (speaking ? stopSpeaking() : speakStep())}
                style={styles.tool} fg={color.cookText}
              />
            </View>
            {step === total - 1 && r.coverUrl ? (
              <StepPhoto uri={r.coverUrl} label={t("{title} 완성 사진", { title: r.title })} category={r.category} dish={r} caption={doneCaption(r.source?.coverCredit, t)} />
            ) : null}
            {/* 글과 사진을 적힌 그대로 보여 주므로 출처도 이 화면에서 밝힌다(DESIGN §22.1) */}
            {step === total - 1 && r.source ? (
              <Text variant="caption" color={color.cookMuted}>
                {t("출처")}, {r.source.attribution ?? r.source.name}, {r.source.license}
                {r.source.coverCredit?.sourceUrl ? `, ${t("사진")}: ${r.source.coverCredit.author} (${r.source.coverCredit.license})` : ""}
              </Text>
            ) : null}
          </>
        )}
      </ScrollView>

      {/* 전체 단계 서랍 손잡이 */}
      <Pressable onPress={() => setDrawer(true)} accessibilityRole="button" accessibilityLabel={t("전체 단계 보기")} style={styles.handle}>
        <View style={styles.handleBar} />
        <Text variant="caption" color={color.cookMuted}>
          {t("전체 단계 보기")}
        </Text>
      </Pressable>

      {/* 큰 이전 / 다음 (1/3 : 2/3) */}
      <View style={styles.nav}>
        <Pressable
          onPress={() => step > 0 && go(step - 1)}
          disabled={step === 0}
          accessibilityRole="button"
          accessibilityLabel={t("이전 단계")}
          style={({ pressed }) => [styles.prev, { opacity: pressed ? 0.7 : 1 }]}
        >
          <Ionicons name="arrow-back" size={21} color={step === 0 ? "#a19d94" : color.cookText} />
          <Text variant="button" color={step === 0 ? "#a19d94" : color.cookText}>
            {t("이전")}
          </Text>
        </Pressable>
        <View style={{ flex: 1 }}>
          <PrimaryButton
            label={step === total - 1 ? t("다 했어요") : t("다음")}
            large
            disabled={needsGuard}
            onPress={() => (step === total - 1 ? finish() : go(step + 1))}
          />
        </View>
      </View>
      <Sheet visible={drawer} onClose={() => setDrawer(false)} dark>
        <Text variant="h2" color={color.cookText}>
          {t("전체 단계")}
        </Text>
        <ScrollView style={{ maxHeight: 460 }}>
          <Checklist
            dark
            items={cards.map((c) => c.step).map((st, i) => ({
              key: cards[i].id,
              title: `${cardTitle(cards[i])} — ${stepIn(uiLang, i)?.text ?? st.text}`,
              sub: st.timerSeconds ? `${st.timerLabel || t("타이머")} ${formatDur(st.timerSeconds)}` : undefined,
              state: i < step ? "done" : i === step ? "current" : "upcoming",
            }))}
            onPress={(i) => {
              setDrawer(false);
              if (i !== step) go(i);
            }}
          />
        </ScrollView>
      </Sheet>
    </View>
  );
}

function formatDur(sec: number) {
  if (sec >= 3600) return `${t("{n}시간", { n: Math.floor(sec / 3600) })}${sec % 3600 ? ` ${t("{n}분", { n: Math.round((sec % 3600) / 60) })}` : ""}`;
  if (sec >= 60) return `${t("{n}분", { n: Math.floor(sec / 60) })}${sec % 60 ? ` ${t("{n}초", { n: sec % 60 })}` : ""}`;
  return t("{n}초", { n: sec });
}

const styles = StyleSheet.create({
  stage: { alignSelf: "flex-start", backgroundColor: color.saffron, minHeight: 30, justifyContent: "center", borderRadius: 10, paddingHorizontal: 11 },
  exitOn: { backgroundColor: color.saffron, borderColor: color.saffron },
  count: { paddingHorizontal: space.screenX, paddingTop: 12 },
  safetyRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  timer: { flexDirection: "row", alignItems: "center", gap: 16, borderWidth: 1, borderColor: color.cookLine, borderRadius: 22, paddingHorizontal: 20, paddingVertical: 18 },
  play: { width: 54, height: 54, borderRadius: 17, backgroundColor: "#1b1a18", alignItems: "center", justifyContent: "center" },
  visual: { width: "100%", aspectRatio: 16 / 9, borderRadius: 22, overflow: "hidden", marginBottom: 20, backgroundColor: color.cookCard },
  visualTag: { position: "absolute", left: 8, bottom: 8, backgroundColor: "rgba(0,0,0,0.55)", borderRadius: 9, paddingHorizontal: 12, paddingVertical: 4 },
  root: { flex: 1, backgroundColor: color.cookBg },
  topRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: space.screenX },
  exit: { width: 44, height: 44, borderRadius: 14, borderWidth: 1, borderColor: color.cookLine, backgroundColor: "#ffffff", alignItems: "center", justifyContent: "center" },
  segments: { flex: 1, flexDirection: "row", gap: 4, paddingHorizontal: 6 },
  segment: { flex: 1, height: 5, borderRadius: 3 },
  timers: { paddingHorizontal: space.screenX, paddingTop: 8, gap: 8 },
  body: { padding: space.screenX, gap: 22, paddingTop: 20 },
  safety: { gap: 7, backgroundColor: "#fff5d9", borderRadius: 18, paddingHorizontal: 16, paddingVertical: 14 },
  guard: { gap: 16, paddingTop: 12 },
  needs: { backgroundColor: color.cookCard, borderRadius: 20, paddingHorizontal: 18, paddingVertical: 16, gap: 4 },
  tools: { gap: 10 },
  second: { marginTop: 10, gap: 2 },
  voiceLangs: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  langChip: { minHeight: 42, justifyContent: "center", paddingHorizontal: 15, borderRadius: 14, borderWidth: 1, borderColor: color.cookLine, backgroundColor: color.cookCard },
  tool: { backgroundColor: "transparent", borderWidth: 1, borderColor: color.cookLine, alignSelf: "flex-start" },
  voiceHint: { paddingHorizontal: space.screenX, paddingTop: 4 },
  handle: { alignItems: "center", gap: 6, minHeight: 46, borderTopWidth: 1, borderTopColor: color.cookLine, justifyContent: "center" },
  handleBar: { width: 40, height: 4, borderRadius: 2, backgroundColor: "#d6d3cc" },
  nav: { flexDirection: "row", gap: 10, paddingHorizontal: space.screenX, paddingTop: 2 },
  prev: { minWidth: 112, height: 56, borderRadius: 17, borderWidth: 1, borderColor: color.cookLine, backgroundColor: "#ffffff", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
});

/** 조리 단계 반복 영상(소리 없음). 불러오지 못하면 아래 사진이 그대로 보인다 */
function StepLoop({ url, label }: { url: string; label: string }) {
  const player = useVideoPlayer(url.replace(/#ai$/, ""), (pl) => {
    pl.loop = true;
    pl.muted = true;
    pl.play();
  });
  return <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="cover" nativeControls={false} accessibilityLabel={label} />;
}

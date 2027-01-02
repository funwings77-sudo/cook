"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { RecipeDetail, RecipeText, SafetyTag, Step, IconKey } from "@sotdam/shared";
import { LOCALES, bodyLanguage, languageName, countryLanguage, doneCaption, getLocale, licenseLink, showsAsWritten, originalText, safetyLabel, cardText, cookAmount, cookPlace, cookPlan, sentencesOf, t } from "@sotdam/shared";
import { api } from "@/lib/api";
import { askLogin, loginHref } from "@/lib/askLogin";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/hooks";
import { chime, hasVoice, speak, stopSpeaking, useVoiceCommands, useWakeLock, type VoiceCommand } from "@/lib/device";
import { clearCookProgress, readCookProgress, readSettings, saveCookProgress } from "@/lib/storage";
import { clock, country, minutesText } from "@/lib/format";
import { errorKind } from "@/lib/errors";
import { Cover } from "@/components/Cover";
import { PaywallSheet } from "@/components/PaywallSheet";
import { ArrowLeft, ArrowRight, CameraIcon, Ic, SparkleIcon, StarIcon, XIcon } from "@/components/Icons";
import { AiHelperSheet } from "@/components/AiHelper";
import { Checklist } from "@/components/Checklist";
import { CookFoods, CookLines, CookRefs, CookTools, PlanCard, cardTitle } from "@/components/CookCards";
import { StepPhoto } from "@/components/StepPhoto";
import { StepFacts, StepScenePanels } from "@/components/StepScene";
import { errorMessage } from "@/lib/errors";
import { BackOrLink, backOrReplace } from "@/components/TopBar";

const SAFETY_ICON: Record<SafetyTag, IconKey> = { KNIFE: "knife", FIRE: "flame", HOT: "thermometer", RAW_MEAT: "soap", ALCOHOL: "shield" };

/** 타이머 고리(64): 남은 만큼 노랑 */
function TimerRing({ left }: { left: number }) {
  const len = 2 * Math.PI * 28;
  return (
    <svg aria-hidden width={64} height={64} viewBox="0 0 64 64" fill="none" strokeWidth={7} className="shrink-0 -rotate-90 max-[359px]:hidden">
      <circle cx={32} cy={32} r={28} stroke="#eceae6" />
      <circle cx={32} cy={32} r={28} stroke="#f7be2b" strokeLinecap="round" strokeDasharray={`${Math.max(0, Math.min(1, left)) * len} ${len}`} opacity={left > 0 ? 1 : 0} />
    </svg>
  );
}

interface Timer { id: string; label: string; total: number; endsAt: number | null; left: number; done: boolean }

/** 1분보다 짧은 시간은 초로 */
const durText = (s: number) => (s < 60 ? t("{n}초", { n: s }) : minutesText(Math.round(s / 60)));
const DANGER = new Set(["KNIFE", "FIRE", "HOT"]);

export function CookMode({ slug }: { slug: string }) {
  const { token, ready } = useAuth();
  const q = useAsync(() => api.recipes.get(slug), [slug, token], ready);

  if (!q.data) {
    return (
      <div className="in-col col-frame fixed inset-y-0 z-50 flex flex-col items-center justify-center gap-4 bg-cook-bg p-8 text-center text-cook-text">
        {q.loading || !ready ? (
          <p className="text-xl font-bold" aria-busy="true">{t("레시피를 펼치는 중이에요…")}</p>
        ) : (
          <>
            <p className="text-[20px] font-semibold">{errorKind(q.error) === "offline" ? t("서버에 연결할 수 없어요") : errorKind(q.error) === "adult" ? t("성인 확인이 필요해요") : t("레시피를 열 수 없어요")}</p>
            <p className="text-cook-muted">{t("잠시 뒤에 다시 해 봐요.")}</p>
            <div className="flex gap-3">
              <button type="button" onClick={q.reload} className="min-h-12 rounded-[15px] border border-cook-line px-6 font-semibold">{t("다시 해 보기")}</button>
              <BackOrLink href={`/recipes/${slug}`} className="flex min-h-12 items-center rounded-[15px] border border-cook-line px-6 font-semibold">{t("레시피로")}</BackOrLink>
            </div>
          </>
        )}
      </div>
    );
  }
  return <CookSession recipe={q.data} onReload={q.reload} />;
}

function CookSession({ recipe: r, onReload }: { recipe: RecipeDetail; onReload: () => void }) {
  const router = useRouter();
  const { token } = useAuth();
  const [badVideo, setBadVideo] = useState<Set<string>>(() => new Set()); // 못 여는 단계 영상은 사진·그림으로
  // ?done=1: 완성 화면에서 로그인하고 돌아온 경우 — 처음 단계가 아니라 완성 화면으로
  const [finished, setFinished] = useState(() => new URLSearchParams(window.location.search).get("done") === "1");
  const [timers, setTimers] = useState<Timer[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const [paywall, setPaywall] = useState(false);
  const [guardian, setGuardian] = useState(false);
  const [adultOk, setAdultOk] = useState(false);
  const started = useRef(false);
  const wake = useWakeLock(!finished);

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
    stepsOnly: r.locked,
    asWritten: showsAsWritten(r), // 실물 레시피 · 사람이 단계 사진을 올린 레시피는 적힌 단계 그대로(DESIGN §22.1)
    sentenceCounts: raw || uiLang === "ko" || uiTx === "error" ? undefined : r.steps.map((_, i) => (uiTx ? sentencesOf(uiTx.steps[i]?.text ?? "").length : undefined)),
  }), [r, raw, uiLang, uiTx]);
  const steps = useMemo(() => cards.map((c) => c.step), [cards]);
  const total = steps.length;
  // 자리는 화면 이름으로 기억한다(번역이 늦게 와서 화면 수가 바뀌어도 그 단계에 머문다)
  const [place, setPlace] = useState("");
  const idx = useMemo(() => {
    const at = cards.findIndex((c) => c.id === place);
    if (at >= 0) return at;
    const m = place.match(/^s(\d+)\./);
    return m ? Math.max(0, cards.findIndex((c) => c.stepIndex === Number(m[1]))) : 0;
  }, [cards, place]);
  const setIdx = useCallback((v: number | ((i: number) => number)) => setPlace(cards[typeof v === "function" ? v(idx) : v]?.id ?? ""), [cards, idx]);
  const ratio = useMemo(() => { const n = typeof window === "undefined" ? 0 : Number(new URLSearchParams(window.location.search).get("servings")); return n > 0 && r.servings ? n / r.servings : 1; }, [r.servings]);
  const [got, setGot] = useState<Set<number>>(() => new Set()); // 꺼내 놓은 재료
  const toggleGot = (i: number) => setGot((s) => { const n = new Set(s); if (!n.delete(i)) n.add(i); return n; });

  // 저장된 진행 위치에서 다시 시작
  const placed = useRef(false);
  useEffect(() => {
    if (placed.current) return;
    placed.current = true;
    // 상세의 단계 카드에서 ?step=N(1부터)으로 들어오면 그 단계부터
    const asked = Number(new URLSearchParams(window.location.search).get("step"));
    const p = readCookProgress(r.slug);
    const at = asked >= 1 && asked <= r.steps.length ? cards.findIndex((c) => c.stepIndex === asked - 1) : p && !p.done ? cookPlace(cards, p, r.steps.length) : 0;
    if (cards[at]) setPlace(cards[at].id);
    setGuardian(readSettings().guardian);
  }, [r.slug, r.steps.length, cards]);

  useEffect(() => {
    if (started.current || total === 0) return;
    started.current = true;
    if (token) void api.recipes.event(r.id, "COOK_START", { step: 1 }).catch(() => undefined);
  }, [r.id, token, total]);

  useEffect(() => {
    if (finished || total === 0) return;
    saveCookProgress({ slug: r.slug, recipeId: r.id, title: r.title, coverUrl: r.coverUrl, step: idx, total, updatedAt: Date.now() });
  }, [idx, finished, r, total]);

  // 타이머 시계
  const anyRunning = timers.some((tm) => tm.endsAt && !tm.done);
  useEffect(() => {
    if (!anyRunning) return;
    const iv = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(iv);
  }, [anyRunning]);
  useEffect(() => {
    const due = timers.filter((tm) => tm.endsAt && !tm.done && tm.endsAt <= now).map((tm) => tm.id);
    if (!due.length) return;
    setTimers((ts) => ts.map((tm) => (due.includes(tm.id) ? { ...tm, done: true, left: 0, endsAt: null } : tm)));
    chime();
    speak(t("타이머가 끝났어요"));
  }, [now, timers]);

  const step: Step | undefined = steps[idx];
  const card = cards[idx];
  const isLast = idx === total - 1;
  // 단계 그림: 사진이 없는 단계도 무엇을 어떻게 하는지 보이게(완성 사진만 되풀이하지 않는다 — DESIGN §21)
  const scene = card?.scene ?? null;
  useEffect(() => {
    if (r.locked) return; // 미리 보기 레시피는 번역하지 않는다
    for (const l of new Set([uiLang, homeLang])) {
      if (raw || l === "ko" || (l !== uiLang && homeOriginal)) continue; // 요리 나라 말은 원문이 있으면 번역을 부르지 않는다
      api.recipes.text(r.id, l).then((x) => setTexts((m) => ({ ...m, [l]: x })), () => setTexts((m) => (m[l] ? m : { ...m, [l]: "error" })));
    }
  }, [r.id, r.locked, raw, uiLang, homeLang, homeOriginal]);
  const stepIn = useCallback((l: string, i: number): { text: string; needs: string[] } | undefined => {
    const c = cards[i];
    if (!c) return undefined;
    if (c.kind !== "STEP") return l === uiLang ? { text: t(c.step.text), needs: [] } : undefined;
    if (l === bodyLang) return { text: c.step.text, needs: c.step.needs };
    const tx = texts[l];
    const got = tx && tx !== "error" ? tx.steps[c.stepIndex] : undefined;
    const text = cardText(c, got?.text);
    return got && text ? { text, needs: c.part === 0 ? got.needs : [] } : undefined;
  }, [cards, texts, uiLang, bodyLang]);
  const nameOf = useCallback((i: number) => (uiTx && uiTx !== "error" ? uiTx.ingredients?.[i]?.name : undefined), [uiTx]);
  const langName = (l: string) => LOCALES.find((x) => x.code === l)?.name ?? l;
  // 읽는 언어: 화면 언어(ui) · 요리 나라 말(home). 두 말이 같으면 고를 것 없음
  const [voiceLang, setVoiceLang] = useState<"ui" | "home">("ui");
  useEffect(() => { try { if (localStorage.getItem("sotdam.cook.voiceLang") === "home") setVoiceLang("home"); } catch { /* 저장소 없음 */ } }, []);
  const pickVoice = (v: "ui" | "home") => { setVoiceLang(v); try { localStorage.setItem("sotdam.cook.voiceLang", v); } catch { /* 저장소 없음 */ } };

  // 단계 읽어 주기(자동): 켜 두면 단계가 바뀔 때마다 소리 내어 읽는다. 브라우저는 사용자가 한 번 눌러야 소리를 내므로 버튼으로 켠다
  const [autoRead, setAutoRead] = useState(false);
  useEffect(() => { try { setAutoRead(localStorage.getItem("sotdam.cook.autoRead") === "1"); } catch { /* 저장소 없음 */ } }, []);
  const readStep = useCallback((i: number) => {
    const st = steps[i];
    if (!st) return;
    if (voiceLang === "home" && homeLang !== uiLang) {
      // 요리 나라 말로: 그 말의 단계 글과 준비물만(안내 문구는 화면 언어라 섞지 않는다). 아직 번역이 없으면 화면 언어로
      const h = stepIn(homeLang, i);
      if (h) { speak([h.text, h.needs.join(", ")].filter(Boolean).join(". "), homeLang); return; }
    }
    const u = stepIn(uiLang, i);
    if (!u) { speak(st.text, bodyLang); return; } // 화면 언어 번역이 아직 없으면 한국어 본문을 한국어 목소리로
    const parts = [`${cardTitle(cards[i])}. ${u.text}`];
    const c = cards[i];
    if (c.kind === "GATHER" || c.kind === "SEASON") parts.push(c.items.map((x) => `${nameOf(x.index) ?? x.food.name} ${cookAmount(r.ingredients[x.index], ratio).main}`).join(", ") + ".");
    parts.push(...c.lines.map((x) => t(x.key, x.vars)));
    if (u.needs.length) parts.push(t("준비할 것은 {needs}이에요.", { needs: u.needs.join(", ") }));
    if (st.timerSeconds) parts.push(t("{label} {time}. 타이머라고 말하거나 버튼을 누르면 시작해요.", { label: st.timerLabel ?? t("타이머"), time: durText(st.timerSeconds) }));
    if (i === total - 1) parts.push(t("마지막 단계예요."));
    speak(parts.join(" "), uiLang);
  }, [steps, cards, total, voiceLang, homeLang, uiLang, bodyLang, stepIn, nameOf, ratio, r.ingredients]);
  const toggleAutoRead = useCallback(() => {
    setAutoRead((on) => {
      const v = !on;
      try { localStorage.setItem("sotdam.cook.autoRead", v ? "1" : "0"); } catch { /* 저장소 없음 */ }
      if (v) readStep(idx); else stopSpeaking();
      return v;
    });
  }, [idx, readStep]);
  const lastRead = useRef(-1);
  useEffect(() => {
    if (!autoRead || finished || lastRead.current === idx) return;
    lastRead.current = idx;
    readStep(idx);
  }, [autoRead, idx, finished, readStep]);
  useEffect(() => () => stopSpeaking(), []);
  // 읽는 언어를 바꾸면(자동 읽기 중이면) 지금 단계를 그 말로 다시 읽는다
  const lastVoice = useRef(voiceLang);
  useEffect(() => {
    if (lastVoice.current === voiceLang) return;
    lastVoice.current = voiceLang;
    if (autoRead && !finished) readStep(idx);
  }, [voiceLang, autoRead, finished, idx, readStep]);

  const startTimer = useCallback((s: Step | undefined) => {
    if (!s?.timerSeconds) return;
    const id = `${s.order}-${Date.now()}`;
    const label = s.timerLabel ?? t("{n}단계 타이머", { n: s.order });
    setNow(Date.now());
    setTimers((ts) => [...ts, { id, label, total: s.timerSeconds!, endsAt: Date.now() + s.timerSeconds! * 1000, left: s.timerSeconds!, done: false }]);
  }, []);

  const finish = useCallback(() => {
    if (r.locked) { setPaywall(true); return; }
    setFinished(true);
    clearCookProgress(r.slug);
    if (token) void api.recipes.event(r.id, "COOK_COMPLETE", { step: r.steps.length }).catch(() => undefined);
  }, [r, token]);

  const next = useCallback(() => { if (isLast) finish(); else setIdx((i) => Math.min(total - 1, i + 1)); }, [isLast, finish, total, setIdx]);
  const prev = useCallback(() => setIdx((i) => Math.max(0, i - 1)), [setIdx]);

  const pauseTimers = useCallback(() => {
    setTimers((ts) => ts.map((x) => (x.endsAt && !x.done ? { ...x, left: (x.endsAt - Date.now()) / 1000, endsAt: null } : x)));
  }, []);
  const onVoice = useCallback((c: VoiceCommand) => {
    if (c === "next") next();
    else if (c === "prev") prev();
    else if (c === "read" && step) readStep(idx);
    else if (c === "timer") startTimer(step);
    else if (c === "stop") { stopSpeaking(); pauseTimers(); }
  }, [next, prev, step, idx, readStep, startTimer, pauseTimers]);
  const voice = useVoiceCommands(onVoice);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (finished) return;
      if (e.key === "ArrowRight") next();
      else if (e.key === "ArrowLeft") prev();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next, prev, finished]);

  if (finished) return <Complete recipe={r} />;

  if (!step) {
    return (
      <div className="in-col col-frame fixed inset-y-0 z-50 flex flex-col items-center justify-center gap-4 bg-cook-bg p-8 text-center text-cook-text">
        <p className="text-[20px] font-semibold">{t("아직 단계가 없는 레시피예요")}</p>
        <BackOrLink href={`/recipes/${r.slug}`} className="flex min-h-12 items-center rounded-[15px] border border-cook-line px-6 font-semibold">{t("레시피로 돌아가기")}</BackOrLink>
      </div>
    );
  }

  const needsGuardian = guardian && !adultOk && step.safety.some((tag) => DANGER.has(tag));
  // 크게: 화면 언어(번역이 아직 없으면 한국어 본문) · 작게: 요리 나라 말(화면 언어와 다를 때). 두 말이 모두 한국어가 아니면 한국어 본문은 감춘다
  const uiText = stepIn(uiLang, idx);
  const primary = uiText ? { lang: uiLang, ...uiText } : { lang: bodyLang, text: step.text, needs: step.needs };
  // 안내는 고른 화면 언어의 글이 없을 때만(요리 나라 말은 없으면 조용히 뺀다). AI 번역을 보여 줄 때는 꼭 밝힌다
  const langNote = raw ? (uiLang === bodyLang ? null : t("아직 번역하지 않은 원문이에요({lang})", { lang: languageName(bodyLang) }))
    : texts[uiLang] === "error" ? t("{lang} 글을 불러오지 못했어요. 한국어로만 보여 드려요.", { lang: langName(uiLang) })
    : uiLang !== "ko" && !texts[uiLang] ? t("다른 언어 글을 준비하는 중이에요…")
    : [uiLang, homeLang].some((l) => sourceOf(l) === "AI") ? t("한국어가 아닌 글은 AI 번역이에요.") : null;
  const homeText = homeLang !== primary.lang ? stepIn(homeLang, idx) : undefined;
  const secondary = homeText ? { lang: homeLang, ...homeText } : undefined;

  return (
    <div className="in-col col-frame fixed inset-y-0 z-50 flex flex-col bg-cook-bg text-cook-text">
      {/* 위: 닫기 · 진행 · 음성 */}
      <div className="flex items-center gap-2 px-5 pt-[max(1rem,env(safe-area-inset-top))]">
        <button type="button" aria-label={t("요리 모드 닫기")} onClick={() => backOrReplace(router, `/recipes/${r.slug}`)} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] border border-cook-line bg-white"><XIcon size={20} /></button>
        <div className={`flex flex-1 px-1.5 ${total > 16 ? "gap-px" : "gap-1"}`} role="progressbar" aria-valuemin={1} aria-valuemax={total} aria-valuenow={idx + 1} aria-label={t("{total}단계 중 {n}단계", { total, n: idx + 1 })}>
          {steps.map((_, i) => <span key={i} className={`h-[5px] min-w-0 flex-1 ${total > 16 ? "first:rounded-l-[3px] last:rounded-r-[3px]" : "rounded-[3px]"} ${i <= idx ? "bg-sd-brand-solid" : "bg-cook-line"}`} />)}
        </div>
        <button type="button" onClick={toggleAutoRead} aria-pressed={autoRead}
          aria-label={autoRead ? t("단계 읽어 주기 끄기") : t("단계 읽어 주기 켜기")}
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] border ${autoRead ? "border-sd-stroke-brand bg-sd-brand-solid" : "border-cook-line bg-white"}`}><Ic name="speaker" size={19} exact /></button>
        {voice.supported && (
          <button type="button" onClick={voice.toggle} aria-pressed={voice.listening}
            aria-label={voice.listening ? t("음성 명령 끄기") : t("음성 명령 켜기")}
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] border ${voice.listening ? "border-sd-stroke-brand bg-sd-brand-solid" : "border-cook-line bg-white"}`}><Ic name="mic" size={19} exact /></button>
        )}
      </div>
      <p className="px-5 pt-3 text-[14px] leading-5 text-cook-muted">
        {t("{total}단계 중 {n}단계", { n: idx + 1, total })}{r.locked ? " " + t("(미리 보기)") : ""}
        {voice.listening && (voice.paused ? ", " + t("읽는 동안은 잠깐 안 들어요") : ", " + t("“다음”, “이전”, “타이머”, “멈춰”, “읽어 줘”라고 말해 보세요"))}
        {voice.listening && voice.heard && !voice.paused && <span className="sr-only" aria-live="polite">{t("들은 말: {heard}", { heard: voice.heard })}</span>}
        {autoRead && ", " + t("단계를 읽어 드려요")}
        {wake && ", " + t("화면이 꺼지지 않아요")}
      </p>
      {voice.error && <p className="px-5 pt-1 text-[14px] text-cook-muted">{voice.error}</p>}
      {homeReady && (
        <div className="flex flex-wrap items-center gap-2 px-5 pt-2" role="radiogroup" aria-label={t("읽는 언어")}>
          <span className="text-[14px] text-cook-muted">{t("읽는 언어")}</span>
          {([["ui", uiLang], ["home", homeLang]] as const).map(([k, l]) => (
            <button key={k} type="button" role="radio" aria-checked={voiceLang === k}
              onClick={() => pickVoice(k)}
              className={`min-h-[42px] rounded-[14px] border px-[15px] text-[15px] ${voiceLang === k ? "border-sd-stroke-brand bg-sd-brand-solid font-semibold" : "border-cook-line bg-cook-card font-medium"}`}>
              {langName(l)}{k === "home" ? ", " + t("요리 나라 말") : ""}
            </button>
          ))}
          {!hasVoice(voiceLang === "home" ? homeLang : uiLang) && <span className="text-[13px] text-cook-muted">{t("이 기기에 이 언어 목소리가 없을 수 있어요")}</span>}
        </div>
      )}

      {/* 가운데: 한 단계 한 화면 */}
      <div className="flex-1 overflow-y-auto px-5 pb-7 pt-5">
        <div className="anim-fade mx-auto w-full max-w-2xl" key={idx}>
          <p className="mb-3 flex w-fit min-h-[30px] items-center rounded-[10px] bg-sd-brand-solid px-[11px] text-[14px] font-medium tabular-nums">{cardTitle(card)}</p>
          {card.kind !== "STEP" ? null : step.loopVideoUrl && !badVideo.has(step.loopVideoUrl) ? (
            <figure className="relative mb-5 aspect-video w-full overflow-hidden rounded-[22px] bg-cook-card">
              <video src={step.loopVideoUrl} poster={step.imageUrl || r.coverUrl || undefined} autoPlay loop muted playsInline
                aria-label={t("{n}단계 영상", { n: card.stepIndex + 1 })}
                onError={() => setBadVideo((s) => new Set(s).add(step.loopVideoUrl!))}
                className="h-full w-full object-cover" />
              {/* AI 로 만든 단계 영상은 늘 그렇다고 알린다(#ai 표지) */}
              {step.loopVideoUrl.endsWith("#ai") && <figcaption className="absolute bottom-2 left-2 rounded-[9px] bg-black/55 px-3 py-1 text-[13px] font-semibold text-white">{t("AI로 만든 영상")}</figcaption>}
            </figure>
          ) : !step.imageUrl ? (
            // 단계 사진이 없으면 할 일을 그린 단계 그림(실물 레시피는 그림 없이 글만). 완성 사진은 마지막 단계에서 '이렇게 되면 완성'으로만
            scene && <StepScenePanels scene={scene} className="mb-5" />
          ) : (
            <StepPhoto key={step.imageUrl} src={step.imageUrl} alt={t("{n}단계 사진", { n: card.stepIndex + 1 })} category={r.category} dish={r} eager className="mb-5"
              caption={step.imageUrl.endsWith("#ai") ? t("AI로 만든 그림") : undefined} />
          )}
          <p className="text-[25px] font-semibold leading-9 tracking-[-1px]" aria-live="polite" lang={primary.lang} dir="auto">{primary.text}</p>
          {secondary && (
            <p className="mt-2.5 text-[17px] font-medium leading-[26px] text-cook-muted" lang={secondary.lang}>
              <span className="mb-0.5 block text-[13px] leading-[18px]">{langName(secondary.lang)}{secondary.lang === homeLang ? ", " + t("요리 나라 말") : ""}{sourceOf(secondary.lang) === "ORIGINAL" ? ", " + t("원문") : ""}</span>
              {secondary.text}
            </p>
          )}
          {langNote && !r.locked && card.kind === "STEP" && <p className="mt-2 text-[13px] text-cook-muted">{langNote}</p>}
          {/* 원문 레시피는 재료 사전으로 알레르기를 확인하지 못한다 — 재료를 꺼내는 첫 화면에서 알린다 */}
          {raw && idx === 0 && <p role="note" className="mt-[22px] rounded-[18px] bg-sd-brand-weak px-4 py-3.5 text-[15px] leading-[22px]">{t("알레르기 재료를 확인하지 못했어요. 재료를 꼭 직접 확인해 주세요.")}</p>}

          {step.timerSeconds ? (
            <button type="button" onClick={() => startTimer(step)} className="mt-[22px] flex w-full items-center gap-4 rounded-[22px] border border-cook-line px-5 py-[18px] text-left">
              <TimerRing left={1} />
              <span className="min-w-0 flex-1">
                <span className="block text-[14px] leading-[19px] text-cook-muted">{step.timerLabel ?? t("타이머")}</span>
                <span className="block text-[33px] font-semibold leading-[39px] tracking-[-1.2px] tabular-nums" aria-label={durText(step.timerSeconds)}>{clock(step.timerSeconds)}</span>
                <span className="sr-only">{t("타이머 시작")}</span>
              </span>
              <span aria-hidden className="flex h-[54px] w-[54px] shrink-0 items-center justify-center rounded-[17px] bg-[#1b1a18] text-white"><Ic name="play" size={19} exact /></span>
            </button>
          ) : null}

          {timers.length > 0 && (
            <ul className={`${step.timerSeconds ? "mt-2" : "mt-[22px]"} space-y-2`} aria-label={t("돌아가는 타이머")}>
              {timers.map((tm) => {
                const left = tm.done ? 0 : tm.endsAt ? (tm.endsAt - now) / 1000 : tm.left;
                return (
                  <li key={tm.id} className={`flex items-center gap-3 rounded-[22px] border py-[18px] pl-5 pr-3 max-[359px]:pl-3 ${tm.done ? "border-sd-stroke-brand bg-sd-brand-weak" : "border-cook-line"}`}>
                    <TimerRing left={tm.total ? left / tm.total : 0} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14px] leading-[19px] text-cook-muted">{tm.label}</span>
                      <span className={`block font-semibold tabular-nums ${tm.done ? "text-[20px] leading-7" : "text-[33px] leading-[39px] tracking-[-1.2px] max-[359px]:text-[26px]"}`} role="timer">{tm.done ? t("끝났어요!") : clock(left)}</span>
                    </span>
                    {!tm.done && (
                      <button type="button" aria-label={tm.endsAt ? t("멈춤") : t("계속")} className="flex h-[54px] w-[54px] shrink-0 items-center justify-center rounded-[17px] bg-[#1b1a18] text-white"
                        onClick={() => setTimers((ts) => ts.map((x) => x.id !== tm.id ? x : x.endsAt ? { ...x, left: (x.endsAt - Date.now()) / 1000, endsAt: null } : { ...x, endsAt: Date.now() + x.left * 1000 }))}>
                        <Ic name={tm.endsAt ? "pause" : "play"} size={19} exact />
                      </button>
                    )}
                    <button type="button" aria-label={t("{label} 지우기", { label: tm.label })} className="flex h-11 w-9 shrink-0 items-center justify-center text-cook-muted" onClick={() => setTimers((ts) => ts.filter((x) => x.id !== tm.id))}><XIcon size={16} /></button>
                  </li>
                );
              })}
            </ul>
          )}

          {scene && <StepFacts scene={scene} korean={uiLang === "ko"} className="mt-[22px]" />}
          {card.kind === "STEP" ? (
            <>
              <CookRefs refs={card.refs} className="mt-[22px]" textOf={(n) => (uiLang === "ko" ? r.steps[n - 1]?.text : uiTx && uiTx !== "error" ? uiTx.steps[n - 1]?.text : undefined)} />
              <CookFoods foods={card.foods} ingredients={r.ingredients} ratio={ratio} nameOf={nameOf} className="mt-[22px]" />
              <CookLines lines={card.lines} title={t("이렇게 해요")} className="mt-[22px]" />
            </>
          ) : (
            <PlanCard card={card} ingredients={r.ingredients} ratio={ratio} korean={uiLang === "ko"} nameOf={nameOf} checked={got} onCheck={toggleGot} />
          )}
          {step.safety.length > 0 && (
            <ul className="mt-[22px] flex flex-col gap-[7px] rounded-[18px] bg-sd-brand-weak px-4 py-3.5" aria-label={t("안전 안내")}>
              {step.safety.map((tag) => (
                <li key={tag} className="flex items-start gap-2.5 text-[15px] leading-[22px]">
                  <Ic name={SAFETY_ICON[tag]} size={17} exact className="mt-[2.5px] text-[#80590a]" />{safetyLabel[tag]}
                </li>
              ))}
            </ul>
          )}

          {card.kind === "STEP" && <CookTools tools={card.tools} className="mt-[22px]" />}
          {isLast && r.coverUrl && (
            <StepPhoto src={r.coverUrl} alt={t("{title} 완성 사진", { title: r.title })} category={r.category} dish={r} className="mt-[22px]" caption={doneCaption(r.source?.coverCredit, t)} />
          )}
          {/* 글과 사진을 적힌 그대로 보여 주므로 출처도 이 화면에서 밝힌다(DESIGN §22.1) */}
          {isLast && r.source && (
            <p className="mt-4 break-words text-[13px] leading-snug text-cook-muted">
              {t("출처")}, {r.source.attribution ?? r.source.name}, {licenseLink(r.source.license) ? <a href={licenseLink(r.source.license)} target="_blank" rel="noreferrer noopener" className="underline">{r.source.license}</a> : r.source.license}
              {r.source.coverCredit?.sourceUrl && <>, {t("사진")}: <a href={r.source.coverCredit.sourceUrl} target="_blank" rel="noreferrer noopener" className="underline">{r.source.coverCredit.author}</a> ({r.source.coverCredit.license})</>}
            </p>
          )}

          {step.needs.length > 0 && (
            <div className="mt-[22px] rounded-[20px] bg-cook-card px-[18px] py-4">
              <p className="text-[14px] leading-5 text-cook-muted">{t("이 단계에 필요한 것")}</p>
              <ul className="mt-[9px] flex flex-wrap gap-1.5">
                {step.needs.map((n, i) => {
                  const a = primary.needs[i] ?? n;
                  const b = secondary?.needs[i];
                  return (
                    <li key={n + i} className="flex min-h-[30px] flex-col justify-center rounded-[10px] bg-white px-[11px] py-1 text-[14px]">
                      <span lang={primary.needs[i] ? primary.lang : "ko"}>{a}</span>
                      {b && b !== a && <span lang={secondary!.lang} className="block text-[13px] font-medium text-cook-muted">{b}</span>}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

        </div>
        {/* 넓은 화면: 전체 단계 목록(오른쪽 패널). 지금 단계는 가운데에 크게. */}
        <aside aria-label={t("전체 단계")} className="hidden">
          <p className="mb-3 text-[15px] font-bold text-cook-muted">{t("전체 {n}단계", { n: total })}</p>
          <Checklist dark onPick={(i) => setIdx(i)}
            items={steps.map((st, i) => ({
              key: cards[i].id,
              label: <span className="line-clamp-2">{st.text}</span>,
              sub: st.timerSeconds ? `${st.timerLabel ?? t("타이머")} ${durText(st.timerSeconds)}` : undefined,
              state: i < idx ? "done" : i === idx ? "current" : "todo",
            }))} />
        </aside>
      </div>

      {/* 아래: 이전(1/3) · 다음(2/3) */}
      <div className="flex gap-2.5 border-t border-cook-line px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3.5">
        <button type="button" onClick={prev} disabled={idx === 0} className="flex min-h-[54px] min-w-[112px] items-center justify-center gap-2 rounded-[17px] border border-cook-line bg-white px-3 text-[16px] font-semibold disabled:text-[#a19d94]">
          <ArrowLeft size={21} /> {t("이전")}
        </button>
        <button type="button" onClick={next} className="flex min-h-[54px] flex-1 items-center justify-center gap-2 rounded-[17px] bg-sd-brand-solid px-3 text-[16px] font-semibold text-sd-fg-on-brand">
          {isLast ? (r.locked ? t("다음 단계 열기") : t("다 했어요")) : t("다음")} <ArrowRight size={21} />
        </button>
      </div>

      {needsGuardian && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center bg-[var(--sd-color-bg-overlay)] p-4" role="dialog" aria-modal="true" aria-label={t("어른 확인")}>
          <div className="anim-sheet w-full max-w-md rounded-[28px] bg-white p-6">
            <p className="flex items-center gap-2 text-[14px] font-semibold text-[#80590a]"><Ic name="shield" size={17} exact />{t("위험한 단계예요")}</p>
            <p className="mt-2 text-[22px] font-semibold tracking-[-0.7px]">{t("어른이 옆에 있나요?")}</p>
            <p className="mt-1 text-cook-muted">{t("불·칼·뜨거운 것을 쓰는 단계는 어른과 함께 해요.")}</p>
            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <button type="button" onClick={prev} className="min-h-[54px] rounded-[17px] border border-cook-line font-semibold">{t("아직이요")}</button>
              <button type="button" onClick={() => setAdultOk(true)} className="min-h-[54px] rounded-[17px] bg-sd-brand-solid font-semibold">{t("네, 같이 있어요")}</button>
            </div>
          </div>
        </div>
      )}

      <PaywallSheet open={paywall} onClose={() => setPaywall(false)}
        reason={t("여기까지가 무료 미리 보기예요. 구독하거나 이 레시피를 사면 끝까지 따라 할 수 있어요.")}
        purchase={r.access === "PAID" && r.priceKrw ? { recipeId: r.id, priceKrw: r.priceKrw } : undefined}
        onPurchased={() => { setPaywall(false); onReload(); }} />
    </div>
  );
}

const doneHref = (slug: string) => `/recipes/${encodeURIComponent(slug)}/cook?done=1`;

/** 완성 화면: 축하 + 사진 남기기 + 별점 한 번 + 다음 추천 2개. 광고 없음. 고정 레이어가 아니라 보통 화면처럼 기둥 안에서 흐른다(테두리 · 모서리가 가려지지 않게). */
function Complete({ recipe: r }: { recipe: RecipeDetail }) {
  const { token } = useAuth();
  const [rating, setRating] = useState(0);
  // 다음 추천: 비슷한 레시피 2개(없거나 실패하면 같은 분류 인기 레시피)
  const recs = useAsync(async () => {
    try { const xs = await api.recipes.similar(r.id, 2); if (xs.length) return xs; } catch { /* 아래로 */ }
    return (await api.recipes.list({ category: r.category, sort: "POPULAR", size: 4 })).items;
  }, [r.id]);
  const nextTwo = (recs.data ?? []).filter((x) => x.id !== r.id).slice(0, 2);

  useEffect(() => { window.scrollTo(0, 0); }, []);

  const [helper, setHelper] = useState(false);
  function rate(n: number) {
    if (rating) return;
    if (!token) { askLogin(doneHref(r.slug)); return; }
    setRating(n);
    void api.recipes.event(r.id, "RATE", { rating: n }).catch(() => undefined);
  }

  return (
    <div className="min-h-dvh px-5 pb-10 pt-12 text-cook-text">
      <div className="mx-auto max-w-md text-center">
        <div aria-hidden className="anim-celebrate mx-auto flex h-[68px] w-[68px] items-center justify-center rounded-full bg-sd-brand-weak"><Ic name="sparkles" size={28} exact /></div>
        <h1 className="mt-4 text-[25px] font-semibold leading-[35px] tracking-[-0.9px]">{t("완성했어요!")}</h1>
        <p className="mt-1 text-cook-muted">{t("{title}, 정말 잘했어요.", { title: r.title })}</p>

        <p className="mt-7 text-[17px] font-semibold">{rating ? t("고마워요! 다음 추천에 반영할게요.") : t("맛은 어땠어요?")}</p>
        <div className="mt-2 flex justify-center gap-1" role="radiogroup" aria-label={t("별점")}>
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={t("{n}점", { n })} onClick={() => rate(n)} disabled={!!rating && rating !== n}
              className={`flex h-14 w-14 items-center justify-center ${n <= rating ? "text-star" : "text-[#a19d94]"}`}>
              <StarIcon size={33} filled={n <= rating} />
            </button>
          ))}
        </div>
        {!token && <p className="mt-1 text-[13px] text-cook-muted">{t("로그인하면 별점이 크리에이터에게 전해져요.")}</p>}

        <CookLogForm recipe={r} rating={rating} />

        <button type="button" onClick={() => setHelper(true)} aria-haspopup="dialog"
          className="mt-[22px] flex min-h-[72px] w-full items-center gap-[13px] rounded-[20px] border border-cook-line px-[13px] py-3 text-left">
          <span aria-hidden className="icon-tile is-warm"><SparkleIcon size={22} /></span>
          <span className="flex-1"><span className="block text-[16px] font-semibold leading-[22px]">{t("다음 할 일")}</span><span className="block text-[14px] leading-5 text-cook-muted">{t("남은 음식 보관법, 다시 데우는 법, 남은 재료로 만들 요리")}</span></span>
          <ArrowRight size={20} />
        </button>
        <AiHelperSheet open={helper} onClose={() => setHelper(false)} recipe={r} />

        {nextTwo.length > 0 && (
          <>
            <p className="sd-text-section mt-[26px] text-left">{t("다음에 만들어 볼까요?")}</p>
            <div className="mt-2.5 grid grid-cols-2 gap-2 text-left">
              {nextTwo.map((x) => (
                <Link key={x.id} href={`/recipes/${x.slug}`} className="card block p-1.5 pb-[13px]">
                  <div className="h-28 overflow-hidden rounded-[15px]"><Cover src={x.coverUrl} alt={x.title} category={x.category} /></div>
                  <p className="px-1.5 pt-2.5 text-[16px] font-semibold leading-[21px] tracking-[-0.5px]">{x.title}</p>
                  <p className="px-1.5 pt-0.5 text-[14px] leading-5 text-cook-muted">{minutesText(x.minutes)}</p>
                </Link>
              ))}
            </div>
          </>
        )}

        <div className="mt-[26px] grid grid-cols-2 gap-2.5">
          <BackOrLink href={`/recipes/${r.slug}`} className="flex min-h-[54px] items-center justify-center rounded-[17px] border border-cook-line font-semibold">{t("레시피 보기")}</BackOrLink>
          <Link href="/" className="flex min-h-[54px] items-center justify-center rounded-[17px] bg-sd-brand-solid font-semibold">{t("홈으로")}</Link>
        </div>
      </div>
    </div>
  );
}

const MAX_PHOTO = 10 * 1024 * 1024;
const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"];

/** 사진 남기기(선택) → 업로드(COOK_PHOTO) → 요리 기록(cooks.create). 내 주방 '만든 요리'에 쌓인다. */
function CookLogForm({ recipe: r, rating }: { recipe: RecipeDetail; rating: number }) {
  const { token } = useAuth();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [state, setState] = useState<"idle" | "uploading" | "saving" | "done">("idle");
  const [err, setErr] = useState<string | null>(null);
  const canStamp = r.status === "PUBLISHED" && r.country !== "ZZ";
  const stamped = canStamp && !!file;
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  if (!token) {
    return <p className="mt-[22px] rounded-[18px] bg-cook-card px-4 py-3.5 text-left text-[14px] leading-[21px] text-cook-muted"><Link href={loginHref(doneHref(r.slug))} className="font-bold text-cook-text underline">{t("로그인")}</Link>{t("하면 사진과 함께 만든 요리를 기록할 수 있어요.")}</p>;
  }
  if (state === "done") {
    return (
      <div className="card anim-fade mt-[22px] p-[18px] text-left">
        <p className="text-[17px] font-semibold">{stamped ? t("{country} 도장을 받았어요!", { country: country(r.country) }) : t("기록했어요")}</p>
        <p className="mt-1 text-[15px] text-cook-muted">{t("내 주방의 ‘만든 요리’에서 언제든 볼 수 있어요.")}</p>
        {stamped && <Link href="/me/passport" className="mr-4 mt-3 inline-flex min-h-12 items-center font-bold underline">{t("내 여권 보기")}</Link>}
        <Link href="/kitchen#cooks" className="mt-3 inline-flex min-h-12 items-center font-bold underline">{t("만든 요리 보러 가기")}</Link>
        <Link href={`/recipes/${r.slug}#write-cook`} className="ml-4 inline-flex min-h-12 items-center font-bold underline">{t("이용후기 쓰기")}</Link>
      </div>
    );
  }

  function pick(f: File | null) {
    setErr(null);
    if (!f) return;
    if (f.type && !PHOTO_TYPES.includes(f.type)) { setErr(t("jpg, png, webp, heic 사진만 올릴 수 있어요.")); return; }
    if (f.size > MAX_PHOTO) { setErr(t("사진이 너무 커요. 10MB 이하로 골라 주세요.")); return; }
    if (preview) URL.revokeObjectURL(preview);
    setFile(f); setPreview(URL.createObjectURL(f));
  }

  async function save() {
    setErr(null);
    try {
      let photoUploadId: string | undefined;
      if (file) {
        setState("uploading");
        const form = new FormData();
        form.append("file", file);
        form.append("purpose", "COOK_PHOTO");
        photoUploadId = (await api.uploads.create(form)).id;
      }
      setState("saving");
      await api.cooks.create({ recipeId: r.id, rating: rating || undefined, note: note.trim() || undefined, photoUploadId });
      setState("done");
    } catch (e) { setErr(errorMessage(e)); setState("idle"); }
  }

  const busy = state === "uploading" || state === "saving";
  return (
    <div className="card mt-[22px] p-[18px] text-left">
      <p className="font-bold">{t("사진 남기기")} <span className="text-[13px] font-normal text-cook-muted">{t("(안 해도 돼요)")}</span></p>
      {canStamp && <p className="mt-1 text-[15px] text-cook-muted">{t("사진을 남기면 여권에 {country} 도장이 찍혀요.", { country: country(r.country) })}</p>}
      <label className="mt-3 flex min-h-32 cursor-pointer flex-col items-center justify-center gap-2 overflow-hidden rounded-[20px] border border-dashed border-[#c9c5bc] text-cook-muted">
        {preview
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={preview} alt={t("고른 사진 미리 보기")} className="max-h-64 w-full object-cover" />
          : <><CameraIcon size={28} /><span className="text-[15px] font-semibold">{t("사진 고르기, 10MB까지")}</span></>}
        <input type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" capture="environment" className="sr-only"
          onChange={(e) => pick(e.target.files?.[0] ?? null)} disabled={busy} />
      </label>
      {file && <button type="button" onClick={() => { setFile(null); if (preview) URL.revokeObjectURL(preview); setPreview(null); }} className="mt-2 min-h-12 text-[14px] font-bold underline" disabled={busy}>{t("사진 빼기")}</button>}
      <label className="mt-3 block">
        <span className="mb-1 block text-[15px] font-bold">{t("한 줄 메모")}</span>
        <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder={t("예: 다음엔 덜 맵게")}
          className="h-14 w-full rounded-[16px] border border-cook-line bg-white px-4 text-[16px] text-cook-text outline-none focus:border-cook-text" />
      </label>
      {err && <p role="alert" className="mt-2 font-semibold">{err}</p>}
      <button type="button" onClick={save} disabled={busy} className="mt-4 min-h-[54px] w-full rounded-[17px] border border-cook-line font-semibold disabled:opacity-50">
        {state === "uploading" ? t("사진을 올리는 중…") : state === "saving" ? t("기록하는 중…") : t("만든 요리 기록하기")}
      </button>
    </div>
  );
}

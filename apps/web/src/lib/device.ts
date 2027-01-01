"use client";

import { useEffect, useRef, useState } from "react";
import { getLocale, intlLocale, isAppLocale, t } from "@sotdam/shared";

/** 화면 꺼짐 막기(Screen Wake Lock API). 지원하지 않으면 조용히 넘어간다. */
export function useWakeLock(active: boolean): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!active || typeof navigator === "undefined" || !("wakeLock" in navigator)) return;
    let sentinel: WakeLockSentinel | null = null;
    let cancelled = false;
    const acquire = async () => {
      try {
        sentinel = await navigator.wakeLock.request("screen");
        if (cancelled) { void sentinel.release(); return; }
        setOn(true);
        sentinel.addEventListener("release", () => setOn(false));
      } catch { setOn(false); }
    };
    const onVis = () => { if (document.visibilityState === "visible" && !cancelled) void acquire(); };
    void acquire();
    document.addEventListener("visibilitychange", onVis);
    return () => { cancelled = true; document.removeEventListener("visibilitychange", onVis); void sentinel?.release().catch(() => undefined); };
  }, [active]);
  return on;
}

// Web Speech API 타입은 브라우저마다 달라서 필요한 만큼만 적는다.
interface RecognitionLike {
  lang: string; continuous: boolean; interimResults: boolean;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  start(): void; stop(): void;
}
type RecognitionCtor = new () => RecognitionLike;

function getRecognition(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export type VoiceCommand = "next" | "prev" | "timer" | "stop" | "read";

/**
 * 명령 낱말(언어별). 한국어는 늘 알아듣고, 화면 언어의 낱말을 더한다(다른 언어끼리 섞으면 잘못 알아듣기 쉬워서).
 * 띄어쓰기·문장부호를 뺀 소문자 글에서 찾는다. 앱(apps/mobile/src/lib/voice.ts)과 같은 표.
 */
type Words = Record<VoiceCommand, string[]>;
const COMMAND_WORDS: Record<string, Words> = {
  ko: { next: ["다음"], prev: ["이전", "다시", "뒤로"], timer: ["타이머"], stop: ["멈춰", "멈춤", "그만", "정지"], read: ["읽어"] },
  en: { next: ["next"], prev: ["previous", "goback", "back"], timer: ["timer"], stop: ["stop", "pause"], read: ["read"] },
  ja: { next: ["次", "つぎ", "ネクスト"], prev: ["前", "まえ", "戻", "もど"], timer: ["タイマー"], stop: ["止め", "とめ", "停止", "ストップ"], read: ["読ん", "読み", "よんで"] },
  zh: { next: ["下一", "下步"], prev: ["上一", "返回", "后退"], timer: ["计时", "定时"], stop: ["停", "暂停"], read: ["读", "念"] },
  es: { next: ["siguiente"], prev: ["anterior", "atrás", "atras"], timer: ["temporizador"], stop: ["detente", "detener", "parar", "pausa", "alto"], read: ["leer", "lee"] },
  fr: { next: ["suivant", "suivante"], prev: ["précédent", "precedent", "retour"], timer: ["minuteur", "minuterie"], stop: ["arrête", "arrete", "stop", "pause"], read: ["lire", "lismoi"] },
  it: { next: ["prossimo", "successivo", "avanti"], prev: ["precedente", "indietro"], timer: ["timer"], stop: ["ferma", "stop", "basta", "pausa"], read: ["leggi"] },
  de: { next: ["weiter", "nächste", "nachste"], prev: ["zurück", "zuruck", "vorherige"], timer: ["timer"], stop: ["stopp", "stop", "halt", "anhalten"], read: ["vorlesen", "lies"] },
  pt: { next: ["próximo", "proximo", "seguinte"], prev: ["anterior", "voltar", "volta"], timer: ["temporizador", "cronômetro", "cronometro"], stop: ["parar", "pare", "pausa"], read: ["leia", "ler"] },
  ru: { next: ["дальше", "следующ", "далее"], prev: ["назад", "предыдущ"], timer: ["таймер"], stop: ["стоп", "останов", "пауза", "хватит"], read: ["прочитай", "читай"] },
  tr: { next: ["sonraki", "ileri"], prev: ["önceki", "onceki", "geri"], timer: ["zamanlayıcı", "zamanlayici"], stop: ["durdur", "dur"], read: ["oku"] },
  th: { next: ["ถัดไป", "ต่อไป"], prev: ["ก่อนหน้า", "ย้อนกลับ"], timer: ["จับเวลา", "ตั้งเวลา"], stop: ["หยุด"], read: ["อ่าน"] },
};
function wordsFor(cmd: VoiceCommand): string[] {
  const l = getLocale();
  return l === "ko" ? COMMAND_WORDS.ko[cmd] : [...COMMAND_WORDS.ko[cmd], ...(COMMAND_WORDS[l]?.[cmd] ?? [])];
}

/** 들은 말을 명령으로 바꾼다. "다음" · "이전/다시" · "타이머" · "멈춰" · "읽어 줘"(+ 화면 언어의 같은 말) */
export function parseCommand(transcript: string): VoiceCommand | null {
  const said = transcript.toLocaleLowerCase().replace(/[\s\p{P}]/gu, "");
  const has = (cmd: VoiceCommand) => wordsFor(cmd).some((w) => said.includes(w));
  for (const cmd of ["read", "stop", "next", "prev", "timer"] as const) if (has(cmd)) return cmd;
  return null;
}

// 읽어 주는 동안에는 마이크를 잠시 쉰다(자기 목소리를 명령으로 듣지 않게).
const speakingListeners = new Set<(speaking: boolean) => void>();
function emitSpeaking(v: boolean) { speakingListeners.forEach((f) => f(v)); }

/**
 * 음성 명령. 켜기 전에는 듣지 않는다(직접 켜야 함). 지원하지 않는 브라우저면 supported=false.
 * speechSynthesis가 말하는 동안은 듣기를 멈췄다가 끝나면 다시 듣는다.
 */
export function useVoiceCommands(onCommand: (c: VoiceCommand) => void) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [paused, setPaused] = useState(false);
  const [heard, setHeard] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const recRef = useRef<RecognitionLike | null>(null);
  const wantRef = useRef(false);
  const pausedRef = useRef(false);
  const cbRef = useRef(onCommand);
  useEffect(() => { cbRef.current = onCommand; }, [onCommand]);
  useEffect(() => { setSupported(!!getRecognition()); return () => { wantRef.current = false; recRef.current?.stop(); }; }, []);

  useEffect(() => {
    const on = (speaking: boolean) => {
      if (!wantRef.current) return;
      if (speaking && !pausedRef.current) {
        pausedRef.current = true; setPaused(true);
        try { recRef.current?.stop(); } catch { /* 이미 멈춤 */ }
      } else if (!speaking && pausedRef.current) {
        pausedRef.current = false; setPaused(false);
        try { recRef.current?.start(); } catch { /* 이미 듣는 중 */ }
      }
    };
    speakingListeners.add(on);
    return () => { speakingListeners.delete(on); };
  }, []);

  function start() {
    const Ctor = getRecognition();
    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = intlLocale(); rec.continuous = true; rec.interimResults = false;
    rec.onresult = (e) => {
      if (typeof window !== "undefined" && window.speechSynthesis?.speaking) return;
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (!r.isFinal) continue;
        const c = parseCommand(r[0].transcript);
        if (c) { setHeard(r[0].transcript.trim()); cbRef.current(c); }
      }
    };
    rec.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") { wantRef.current = false; setListening(false); setError(t("마이크를 쓸 수 없어요. 브라우저 설정에서 허용해 주세요.")); }
    };
    // 브라우저가 잠깐 쉬면 저절로 끝나므로, 켜 둔 동안(읽는 중이 아니면) 다시 듣는다.
    rec.onend = () => {
      if (wantRef.current && !pausedRef.current) { try { rec.start(); } catch { setListening(false); } }
      else if (!wantRef.current) setListening(false);
    };
    recRef.current = rec; wantRef.current = true; pausedRef.current = false; setPaused(false); setError(null);
    try { rec.start(); setListening(true); } catch { setListening(false); }
  }
  function stop() { wantRef.current = false; pausedRef.current = false; setPaused(false); recRef.current?.stop(); setListening(false); }
  return { supported, listening, paused, heard, error, toggle: () => (listening ? stop() : start()) };
}

/** 단계 문장을 소리 내어 읽어 준다(지원할 때만). 읽는 동안 음성 명령은 잠시 쉰다. */
export function speak(text: string, lang?: string) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  // lang을 주면 그 말로(요리 모드 '읽는 언어'), 없으면 글에 한글이 있으면 한국어 목소리, 아니면 화면 언어
  u.lang = lang ? (isAppLocale(lang) ? intlLocale(lang) : lang) : /[가-힣]/.test(text) ? "ko-KR" : intlLocale(); u.rate = 0.95;
  const voice = window.speechSynthesis.getVoices().find((v) => v.lang.replace("_", "-").toLowerCase().startsWith(u.lang.slice(0, 2).toLowerCase()));
  if (voice) u.voice = voice;
  u.onstart = () => emitSpeaking(true);
  u.onend = () => emitSpeaking(false);
  u.onerror = () => emitSpeaking(false);
  emitSpeaking(true);
  window.speechSynthesis.speak(u);
}

/** 이 기기에 그 말 목소리가 있는지(목록을 아직 못 받았으면 true — 브라우저가 알아서 고른다) */
export function hasVoice(lang: string): boolean {
  if (typeof window === "undefined" || !("speechSynthesis" in window) || !isAppLocale(lang)) return false;
  const all = window.speechSynthesis.getVoices();
  return all.length === 0 || all.some((v) => v.lang.replace("_", "-").toLowerCase().startsWith(lang));
}

/** 읽기를 멈춘다. */
export function stopSpeaking() {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  emitSpeaking(false);
}

/** 타이머 끝 알림: 짧은 소리 + 진동. */
export function chime() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (Ctx) {
      const ctx = new Ctx();
      [0, 0.35, 0.7].forEach((at) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.value = 880; o.connect(g); g.connect(ctx.destination);
        g.gain.setValueAtTime(0.0001, ctx.currentTime + at);
        g.gain.exponentialRampToValueAtTime(0.3, ctx.currentTime + at + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + at + 0.3);
        o.start(ctx.currentTime + at); o.stop(ctx.currentTime + at + 0.32);
      });
      setTimeout(() => void ctx.close(), 1500);
    }
  } catch { /* 소리 못 냄 */ }
  navigator.vibrate?.([200, 100, 200]);
}

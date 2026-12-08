import { useEffect, useRef, useState } from "react";
import { requireOptionalNativeModule } from "expo";
import { getLocale, intlLocale } from "@sotdam/shared";
import type { ExpoSpeechRecognitionModule as ModType } from "expo-speech-recognition";

/**
 * 요리 모드 음성 명령. expo-speech-recognition은 개발 빌드에만 들어 있으므로
 * 네이티브 모듈이 없으면(Expo Go) 아무것도 하지 않고 available=false.
 */
type Mod = typeof ModType;
let mod: Mod | null = null;
try {
  if (requireOptionalNativeModule("ExpoSpeechRecognition")) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    mod = (require("expo-speech-recognition") as { ExpoSpeechRecognitionModule: Mod }).ExpoSpeechRecognitionModule;
  }
} catch {
  mod = null;
}

export const voiceAvailable = (): boolean => {
  try {
    return !!mod && mod.isRecognitionAvailable();
  } catch {
    return false;
  }
};

export type VoiceCommand = "next" | "prev" | "timer" | "stop" | "read";

/**
 * 명령 낱말(언어별). 한국어는 늘 알아듣고, 화면 언어의 낱말을 더한다(다른 언어끼리 섞으면 잘못 알아듣기 쉬워서).
 * 띄어쓰기·문장부호를 뺀 소문자 글에서 찾는다. 웹(apps/web/src/lib/device.ts)과 같은 표.
 */
type Words = Record<VoiceCommand, string[]>;
const COMMAND_WORDS: Record<string, Words> = {
  ko: { next: ["다음"], prev: ["이전", "다시", "뒤로"], timer: ["타이머"], stop: ["멈춰", "멈춤", "정지", "그만"], read: ["읽어"] },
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
const CMDS: VoiceCommand[] = ["next", "prev", "timer", "stop", "read"];
function wordsFor(cmd: VoiceCommand): string[] {
  const l = getLocale();
  return l === "ko" ? COMMAND_WORDS.ko[cmd] : [...COMMAND_WORDS.ko[cmd], ...(COMMAND_WORDS[l]?.[cmd] ?? [])];
}

/** 말 → 명령. 가장 마지막에 나온 명령 낱말을 쓴다(한국어 + 화면 언어). */
export function parseCommand(text: string): VoiceCommand | null {
  const said = text.toLocaleLowerCase().replace(/[\s\p{P}]/gu, "");
  let best: { at: number; cmd: VoiceCommand } | null = null;
  for (const cmd of CMDS) {
    for (const w of wordsFor(cmd)) {
      const at = said.lastIndexOf(w);
      if (at >= 0 && (!best || at >= best.at)) best = { at, cmd };
    }
  }
  return best?.cmd ?? null;
}

/** 인식기에 미리 알려 줄 낱말(한국어 + 화면 언어) */
function hintWords(): string[] {
  const ko = ["다음", "이전", "다시", "타이머", "멈춰", "정지", "읽어 줘"];
  const l = getLocale();
  if (l === "ko" || !COMMAND_WORDS[l]) return ko;
  return [...ko, ...CMDS.map((c) => COMMAND_WORDS[l][c][0])];
}

export async function requestVoicePermission(): Promise<boolean> {
  if (!mod) return false;
  try {
    return (await mod.requestPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

/**
 * 켜져 있고 TTS가 말하지 않을 때만 듣는다(연속 인식, 화면 언어).
 * 인식이 끝나 버리면(안드로이드 무음 등) 다시 시작한다.
 */
export function useVoiceCommands(enabled: boolean, paused: boolean, onCommand: (c: VoiceCommand) => void) {
  const [listening, setListening] = useState(false);
  const cb = useRef(onCommand);
  cb.current = onCommand;
  const active = enabled && !paused && !!mod;
  const activeRef = useRef(active);
  activeRef.current = active;

  useEffect(() => {
    if (!mod) return;
    const m = mod;
    const subs = [
      m.addListener("result", (e) => {
        if (!e.isFinal) return;
        const cmd = parseCommand(e.results[0]?.transcript ?? "");
        if (cmd) cb.current(cmd);
      }),
      m.addListener("start", () => setListening(true)),
      m.addListener("end", () => {
        setListening(false);
        if (activeRef.current) setTimeout(() => activeRef.current && safeStart(m), 300);
      }),
      m.addListener("error", () => setListening(false)),
    ];
    return () => subs.forEach((s) => s.remove());
  }, []);

  useEffect(() => {
    if (!mod) return;
    if (active) safeStart(mod);
    else safeAbort(mod);
    return () => {
      if (mod) safeAbort(mod);
    };
  }, [active]);

  return { listening };
}

function safeStart(m: Mod) {
  try {
    m.start({ lang: intlLocale(), interimResults: false, continuous: true, contextualStrings: hintWords() });
  } catch {
    // 이미 듣는 중 등
  }
}
function safeAbort(m: Mod) {
  try {
    m.abort();
  } catch {
    // 무시
  }
}

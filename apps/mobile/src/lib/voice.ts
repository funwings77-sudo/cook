import { useEffect, useRef, useState } from "react";
import { requireOptionalNativeModule } from "expo";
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

/** 말 → 명령. 가장 마지막에 나온 명령 낱말을 쓴다. */
export function parseCommand(text: string): VoiceCommand | null {
  const t = text.replace(/\s/g, "");
  const rules: [RegExp, VoiceCommand][] = [
    [/다음/g, "next"],
    [/(이전|다시|뒤로)/g, "prev"],
    [/타이머/g, "timer"],
    [/(멈춰|정지|그만)/g, "stop"],
    [/(읽어)/g, "read"],
  ];
  let best: { at: number; cmd: VoiceCommand } | null = null;
  for (const [re, cmd] of rules) {
    for (const m of t.matchAll(re)) if (!best || (m.index ?? 0) >= best.at) best = { at: m.index ?? 0, cmd };
  }
  return best?.cmd ?? null;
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
 * 켜져 있고 TTS가 말하지 않을 때만 듣는다(연속 인식, ko-KR).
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
    m.start({ lang: "ko-KR", interimResults: false, continuous: true, contextualStrings: ["다음", "이전", "다시", "타이머", "멈춰", "정지", "읽어 줘"] });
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

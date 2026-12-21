/**
 * 기기 안 받아쓰기 — 영상 파일의 소리를 브라우저에서 꺼내 16kHz 모노로 바꾸고, Whisper 작업자(Web Worker)에 맡긴다.
 * 영상과 소리는 서버로 보내지 않는다. 서버에는 받아 적은 글(시각 포함)만 보낸다.
 */
import { t } from "@sotdam/shared";

export type SpeechSegment = { start: number; end: number; text: string };
export type SpeechProgress = { pct: number; label: string; preview?: string };

const RATE = 16000;
/** 소리를 꺼낼 수 있는 가장 긴 영상(메모리: 15분 · 16kHz · 2채널 ≈ 115MB) */
const MAX_SECONDS = 15 * 60 + 5;

export function speechSupported(): boolean {
  return typeof window !== "undefined" && typeof Worker !== "undefined" && typeof WebAssembly !== "undefined"
    && (typeof AudioContext !== "undefined" || "webkitAudioContext" in window);
}

/** 영상 → 16kHz 모노 소리. 처음부터 16kHz 로 풀어 메모리를 아낀다(안 되는 브라우저는 기본 속도로 풀고 줄인다) */
export async function decodeAudio(file: File): Promise<{ audio: Float32Array; seconds: number }> {
  const buf = await file.arrayBuffer();
  const AC: typeof AudioContext = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  let ctx: AudioContext;
  try { ctx = new AC({ sampleRate: RATE }); } catch { ctx = new AC(); }
  let decoded: AudioBuffer;
  try {
    decoded = await ctx.decodeAudioData(buf);
  } catch {
    throw new Error("NO_AUDIO");
  } finally {
    void ctx.close();
  }
  if (decoded.duration > MAX_SECONDS) throw new Error("TOO_LONG");
  let mono: Float32Array;
  if (decoded.sampleRate === RATE) {
    mono = new Float32Array(decoded.length);
    for (let c = 0; c < decoded.numberOfChannels; c++) {
      const ch = decoded.getChannelData(c);
      for (let i = 0; i < ch.length; i++) mono[i] += ch[i] / decoded.numberOfChannels;
    }
  } else {
    const off = new OfflineAudioContext(1, Math.ceil(decoded.duration * RATE), RATE);
    const src = off.createBufferSource();
    src.buffer = decoded;
    src.connect(off.destination);
    src.start();
    mono = (await off.startRendering()).getChannelData(0).slice(); // 작업자로 넘길 수 있게 따로 복사
  }
  return { audio: mono, seconds: decoded.duration };
}

/** 받아 적기. signal 로 멈추면 작업자를 바로 끝낸다 */
export async function transcribe(file: File, onProgress: (p: SpeechProgress) => void, signal?: AbortSignal): Promise<{ segments: SpeechSegment[]; seconds: number }> {
  onProgress({ pct: 1, label: t("영상에서 소리를 꺼내는 중") });
  const { audio, seconds } = await decodeAudio(file);
  if (signal?.aborted) throw new DOMException("취소", "AbortError");

  const worker = new Worker(new URL("./speech.worker.ts", import.meta.url), { type: "module" });
  try {
    return await new Promise((resolve, reject) => {
      signal?.addEventListener("abort", () => reject(new DOMException("취소", "AbortError")), { once: true });
      worker.onerror = (e) => reject(new Error(e.message || "WORKER"));
      worker.onmessage = (e: MessageEvent<{ type: string; pct?: number; text?: string; segments?: SpeechSegment[]; message?: string }>) => {
        const m = e.data;
        if (m.type === "load") onProgress({ pct: 3 + Math.round((m.pct ?? 0) * 0.27), label: t("음성 인식 모델을 내려받는 중(처음 한 번 약 80MB)") });
        else if (m.type === "progress") onProgress({ pct: 30 + Math.round((m.pct ?? 0) * 0.68), label: t("영상 속 말을 이 기기에서 받아 적는 중"), preview: m.text || undefined });
        else if (m.type === "done") resolve({ segments: m.segments ?? [], seconds });
        else if (m.type === "error") reject(new Error(m.message || "ASR"));
      };
      worker.postMessage({ audio, language: "korean" }, [audio.buffer]);
    });
  } finally {
    worker.terminate();
  }
}

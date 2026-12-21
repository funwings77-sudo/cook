/// <reference lib="webworker" />
/**
 * 기기 안 받아쓰기 작업자(Web Worker) — Whisper(base, int8 · 약 77MB · Apache-2.0)를 WebAssembly 로 돌린다.
 * 화면이 멈추지 않도록 따로 돌고, 소리는 기기 밖으로 나가지 않는다. 모델은 처음 한 번 내려받아 브라우저가 보관한다.
 *
 * 받는 것: { audio: Float32Array(16kHz 모노), language }
 * 보내는 것: { type: "load", pct } · { type: "progress", pct, text } · { type: "done", segments } · { type: "error", message }
 */
import { pipeline, env, type AutomaticSpeechRecognitionPipeline } from "@huggingface/transformers";

const MODEL = "onnx-community/whisper-base";
const RATE = 16000;
const WINDOW = 30 * RATE; // Whisper 가 한 번에 듣는 길이
const SEARCH = 5 * RATE; // 창 끝 5초 안에서 가장 조용한 곳에서 자른다(낱말이 잘리지 않게)

env.allowLocalModels = false;

type Segment = { start: number; end: number; text: string };
type Chunk = { timestamp: [number, number | null]; text: string };

let asr: Promise<AutomaticSpeechRecognitionPipeline> | null = null;

function load(): Promise<AutomaticSpeechRecognitionPipeline> {
  if (!asr) {
    const loaded: Record<string, { loaded: number; total: number }> = {};
    asr = pipeline("automatic-speech-recognition", MODEL, {
      dtype: { encoder_model: "q8", decoder_model_merged: "q8" },
      device: "wasm",
      progress_callback: (p: { status: string; file?: string; loaded?: number; total?: number }) => {
        if (p.status === "progress" && p.file && p.total) {
          loaded[p.file] = { loaded: p.loaded ?? 0, total: p.total };
          const all = Object.values(loaded);
          const pct = Math.round((all.reduce((a, f) => a + f.loaded, 0) / Math.max(1, all.reduce((a, f) => a + f.total, 0))) * 100);
          postMessage({ type: "load", pct });
        }
      },
    }) as Promise<AutomaticSpeechRecognitionPipeline>;
    asr.catch(() => { asr = null; });
  }
  return asr;
}

/** start 부터 최대 30초. 끝 5초 안에서 20ms 단위 에너지가 가장 낮은 곳을 끝으로 고른다 */
function cut(audio: Float32Array, start: number): number {
  const hardEnd = Math.min(audio.length, start + WINDOW);
  if (hardEnd === audio.length) return hardEnd;
  const frame = RATE / 50;
  let best = hardEnd, bestEnergy = Infinity;
  for (let f = hardEnd - SEARCH; f + frame <= hardEnd; f += frame) {
    let e = 0;
    for (let i = f; i < f + frame; i++) e += audio[i] * audio[i];
    if (e < bestEnergy) { bestEnergy = e; best = f + frame / 2; }
  }
  return Math.max(start + RATE, Math.floor(best));
}

/** 창 전체가 거의 무음이면 건너뛴다(Whisper 가 무음에서 없는 말을 지어내는 것을 막는다) */
function silent(x: Float32Array): boolean {
  let e = 0;
  for (let i = 0; i < x.length; i++) e += x[i] * x[i];
  return Math.sqrt(e / Math.max(1, x.length)) < 0.004;
}

/** Whisper 가 무음 · 잡음에서 자주 지어내는 문장 */
const HALLUCINATION = /^(시청해 ?주셔서 감사합니다|구독(과)? 좋아요|MBC 뉴스|자막 제공|감사합니다\.?)$/;

self.onmessage = async (e: MessageEvent<{ audio: Float32Array; language: string }>) => {
  try {
    const { audio, language } = e.data;
    const run = await load();
    postMessage({ type: "progress", pct: 0, text: "" });
    const segments: Segment[] = [];
    let start = 0;
    while (start < audio.length) {
      const end = cut(audio, start);
      const slice = audio.subarray(start, end);
      if (!silent(slice)) {
        const out = await run(slice, { language, task: "transcribe", return_timestamps: true }) as { text: string; chunks?: Chunk[] };
        const offset = start / RATE;
        const chunks = out.chunks?.length ? out.chunks : [{ timestamp: [0, slice.length / RATE] as [number, number], text: out.text }];
        for (const c of chunks) {
          const text = c.text.trim();
          if (!text || HALLUCINATION.test(text)) continue;
          const s = offset + (c.timestamp[0] ?? 0);
          const t = offset + (c.timestamp[1] ?? slice.length / RATE);
          const prev = segments[segments.length - 1];
          if (prev && prev.text === text) continue; // 같은 말 되풀이(창 경계)
          segments.push({ start: Math.round(s * 10) / 10, end: Math.round(t * 10) / 10, text });
        }
      }
      start = end;
      postMessage({ type: "progress", pct: Math.round((start / audio.length) * 100), text: segments[segments.length - 1]?.text ?? "" });
    }
    postMessage({ type: "done", segments });
  } catch (err) {
    postMessage({ type: "error", message: err instanceof Error ? err.message : String(err) });
  }
};

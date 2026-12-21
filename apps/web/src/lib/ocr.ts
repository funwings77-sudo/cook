/**
 * 기기 안 글자 인식(OCR) — 손글씨 · 요리책 · 레시피 카드 사진을 글로 바꾼다.
 * tesseract.js(WebAssembly, Apache-2.0)를 쓸 때만 불러오고, 사진은 서버로 보내지 않는다.
 * 처음 한 번 한국어 · 영어 글자 데이터(수 MB)를 내려받고, 그 뒤에는 브라우저가 보관한 것을 쓴다.
 */

import { t } from "@sotdam/shared";
import { fixCookingText } from "./ocrFix";

export type OcrProgress = { pct: number; label: string };

/** 긴 변을 2000px 안팎으로 맞추고 흑백 · 대비를 올린다(작은 사진은 키우고 큰 사진은 줄인다) */
async function prepare(file: File): Promise<HTMLCanvasElement | File> {
  try {
    const bmp = await createImageBitmap(file);
    const long = Math.max(bmp.width, bmp.height);
    const scale = Math.min(2.5, Math.max(0.4, 2000 / long));
    const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const g = c.getContext("2d", { willReadFrequently: true });
    if (!g) return file;
    g.imageSmoothingQuality = "high";
    g.drawImage(bmp, 0, 0, w, h);
    bmp.close();
    const img = g.getImageData(0, 0, w, h);
    const d = img.data;
    // 밝기 분포의 2% · 98% 지점을 양 끝으로 늘린다(그림자 · 누런 종이에 강하다)
    const hist = new Uint32Array(256);
    for (let i = 0; i < d.length; i += 4) hist[(d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000 | 0]++;
    const total = w * h;
    let lo = 0, hi = 255, acc = 0;
    for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= total * 0.02) { lo = v; break; } }
    acc = 0;
    for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc >= total * 0.02) { hi = v; break; } }
    const span = Math.max(1, hi - lo);
    for (let i = 0; i < d.length; i += 4) {
      const y = (d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000;
      const v = Math.max(0, Math.min(255, ((y - lo) * 255) / span));
      d[i] = d[i + 1] = d[i + 2] = v;
    }
    g.putImageData(img, 0, 0);
    return c;
  } catch {
    return file; // 브라우저가 못 그리는 형식이면 원본 그대로
  }
}

/** 줄 끝 공백 · 빈 줄 정리, 신뢰도가 아주 낮은 줄(얼룩 · 그림)은 버린다 */
function clean(lines: { text: string; confidence: number }[]): string {
  return lines
    .filter((l) => l.text.trim().length > 0 && l.confidence >= 35)
    .map((l) => l.text.replace(/[ \t]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** 사진 여러 장을 차례로 읽어 한 글로 잇는다. 평균 신뢰도(0~100)를 함께 돌려준다 */
export async function recognize(files: File[], onProgress: (p: OcrProgress) => void, signal?: AbortSignal): Promise<{ text: string; confidence: number; fixes: number }> {
  onProgress({ pct: 2, label: t("글자 인식 도구를 준비하는 중") });
  const { createWorker } = await import("tesseract.js");
  let current = 0;
  const worker = await createWorker(["kor", "eng"], 1, {
    logger: (m: { status: string; progress: number }) => {
      if (m.status === "recognizing text") {
        const pct = 10 + Math.round(((current + m.progress) / files.length) * 88);
        onProgress({ pct, label: files.length > 1 ? t("사진 {n}/{total}의 글자를 읽는 중", { n: current + 1, total: files.length }) : t("사진의 글자를 읽는 중") });
      } else if (m.status.includes("loading")) {
        onProgress({ pct: 2 + Math.round(m.progress * 8), label: t("한국어 글자 데이터를 불러오는 중(처음 한 번만)") });
      }
    },
  });
  try {
    const parts: string[] = [];
    let confSum = 0;
    for (current = 0; current < files.length; current++) {
      if (signal?.aborted) throw new DOMException("취소", "AbortError");
      const input = await prepare(files[current]);
      const { data } = await worker.recognize(input, {}, { blocks: true, text: true });
      const lines = (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.map((l) => ({ text: l.text, confidence: l.confidence }))));
      parts.push(lines.length ? clean(lines) : data.text.trim());
      confSum += data.confidence;
    }
    onProgress({ pct: 100, label: t("다 읽었어요") });
    const fixed = fixCookingText(parts.filter(Boolean).join("\n\n"));
    return { text: fixed.text, confidence: Math.round(confSum / Math.max(1, files.length)), fixes: fixed.fixes };
  } finally {
    await worker.terminate();
  }
}

import { ApiClientError, getLocale, t, type ExtractJob } from "@sotdam/shared";
import { API_URL } from "./config";
import { readToken } from "./storage";

/** 레시피 추출용 사진: 긴 변 2400px(AI가 원본 해상도로 읽는 크기 안) · jpg 0.9. 방향(EXIF)을 바로잡고, heic 처럼 서버가 못 읽는 형식도 jpg 로 바꾼다. */
export const PHOTO_LONG_EDGE = 2400;
export const PHOTO_MAX = 4;
export const VIDEO_MAX_BYTES = 300 * 1024 * 1024;
export const VIDEO_MAX_SECONDS = 15 * 60;

export async function compressPhoto(file: File): Promise<File> {
  if (!file.type.startsWith("image/") && !/\.(heic|heif|jpe?g|png|webp)$/i.test(file.name)) throw new Error(t("사진 파일만 고를 수 있어요."));
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    // 브라우저가 못 여는 형식(일부 heic): 작고 서버가 읽는 형식이면 그대로 올린다
    if (/^image\/(jpeg|png|webp)$/.test(file.type) && file.size <= 10 * 1024 * 1024) return file;
    throw new Error(t("이 사진은 열 수 없어요. 휴대폰 설정에서 '호환성 우선'으로 찍거나 다른 사진을 골라 주세요."));
  }
  const scale = Math.min(1, PHOTO_LONG_EDGE / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * scale)), h = Math.max(1, Math.round(bmp.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error(t("사진을 줄이지 못했어요."));
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, w, h);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", 0.9));
  if (!blob) throw new Error(t("사진을 줄이지 못했어요."));
  return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
}

/** 영상 길이(초). 브라우저가 못 읽으면 null — 서버가 다시 확인한다 */
export function videoDuration(file: File): Promise<number | null> {
  return new Promise((ok) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement("video");
    v.preload = "metadata";
    const done = (d: number | null) => { URL.revokeObjectURL(url); ok(d); };
    v.onloadedmetadata = () => done(Number.isFinite(v.duration) ? v.duration : null);
    v.onerror = () => done(null);
    setTimeout(() => done(null), 8000);
    v.src = url;
  });
}

/** 영상 파일을 추출 주소로 바로 올린다(진행률 표시 · fetch 는 올리기 진행률을 주지 않아 XHR). 돌려받는 것은 작업 */
export function uploadExtractVideo(file: File, dishHint: string, onProgress: (pct: number) => void, signal?: AbortSignal): Promise<ExtractJob> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${API_URL}/me/recipes/extract/video`);
    const token = readToken();
    if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    xhr.setRequestHeader("Accept-Language", getLocale());
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100)); };
    xhr.onload = () => {
      let body: unknown;
      try { body = xhr.responseText ? JSON.parse(xhr.responseText) : undefined; } catch { body = undefined; }
      if (xhr.status >= 200 && xhr.status < 300) resolve(body as ExtractJob);
      else if (xhr.status === 413) reject(new ApiClientError(413, { code: "TOO_LARGE", message: t("영상이 너무 커요. 300MB 아래로 올려 주세요.") }));
      else reject(new ApiClientError(xhr.status, (body as { code: string; message: string }) ?? { code: "HTTP_" + xhr.status, message: t("영상을 올리지 못했어요.") }));
    };
    xhr.onerror = () => reject(new Error(t("영상을 올리지 못했어요. 인터넷 연결을 확인해 주세요.")));
    xhr.onabort = () => reject(new Error(t("올리기를 멈췄어요.")));
    if (signal) signal.addEventListener("abort", () => xhr.abort(), { once: true });
    const form = new FormData();
    form.append("file", file);
    if (dishHint.trim()) form.append("dishHint", dishHint.trim());
    xhr.send(form);
  });
}

/** 영상 공유 링크인지(서버와 같은 기준의 간단판 — 최종 판단은 서버) */
export function isVideoLink(url: string): boolean {
  try {
    const u = new URL(url.trim());
    const h = u.hostname.replace(/^(www|m|music)\./, "");
    if (h === "youtu.be") return true;
    if (h === "youtube.com") return u.pathname === "/watch" || /^\/(shorts|live|embed)\//.test(u.pathname);
    if (h === "tiktok.com") return /\/video\/\d+/.test(u.pathname);
    if (h === "vm.tiktok.com" || h === "vt.tiktok.com") return true;
    if (h === "instagram.com") return /^\/(reel|reels|p|tv)\//.test(u.pathname);
    return false;
  } catch {
    return false;
  }
}

/** 0:00 꼴 */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const mm = Math.floor(s / 60) % 60, hh = Math.floor(s / 3600), ss = s % 60;
  return hh > 0 ? `${hh}:${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}` : `${mm}:${String(ss).padStart(2, "0")}`;
}

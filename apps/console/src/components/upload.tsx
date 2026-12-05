"use client";
import { useEffect, useId, useRef, useState } from "react";
import type { Upload, UploadPurpose } from "@sotdam/shared";
import { api, errorMessage } from "@/lib/api";
import { cx } from "./ui";

/** 계약(docs/API.md v2 업로드): 이미지 10MB(jpeg·png·webp·heic), 강의 영상 500MB(mp4). */
export const IMAGE_MAX_BYTES = 10 * 1024 * 1024;
export const VIDEO_MAX_BYTES = 500 * 1024 * 1024;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"];
const IMAGE_EXT = /\.(jpe?g|png|webp|heic|heif)$/i;
const VIDEO_TYPES = ["video/mp4"];
const VIDEO_EXT = /\.mp4$/i;

export function bytesLabel(n: number): string {
  if (n >= 1024 * 1024) return `${(n / 1024 / 1024).toFixed(n >= 100 * 1024 * 1024 ? 0 : 1)}MB`;
  if (n >= 1024) return `${Math.round(n / 1024)}KB`;
  return `${n}B`;
}

/** 서버로 보내기 전에 크기·형식을 먼저 확인한다(서버도 파일 머리 바이트로 다시 확인). */
export function checkFile(file: File, video: boolean): string | undefined {
  const types = video ? VIDEO_TYPES : IMAGE_TYPES;
  const ext = video ? VIDEO_EXT : IMAGE_EXT;
  const max = video ? VIDEO_MAX_BYTES : IMAGE_MAX_BYTES;
  if (!types.includes(file.type) && !ext.test(file.name)) {
    return video ? "mp4 영상만 올릴 수 있어요." : "jpg · png · webp · heic 사진만 올릴 수 있어요.";
  }
  if (file.size > max) return `파일이 너무 커요. ${bytesLabel(max)}까지 올릴 수 있어요. (지금 ${bytesLabel(file.size)})`;
  return undefined;
}

export async function uploadFile(file: File, purpose: UploadPurpose): Promise<Upload> {
  const form = new FormData();
  form.append("file", file);
  form.append("purpose", purpose);
  return api.uploads.create(form);
}

type Phase = { kind: "idle" } | { kind: "uploading"; name: string; bytes: number } | { kind: "done"; bytes: number } | { kind: "error"; message: string };

/**
 * 파일 올리기 + 미리보기. 올리기가 끝나면 onChange(url, upload)로 돌려준다.
 * 주소 직접 입력도 함께 둔다(외부 CDN 이미지 등).
 */
export function FileUpload({ purpose, value, onChange, label = "사진", allowUrl = true, compact, disabled }: {
  purpose: UploadPurpose;
  value: string;
  onChange: (url: string, upload?: Upload) => void;
  label?: string;
  allowUrl?: boolean;
  compact?: boolean;
  disabled?: boolean;
}) {
  const video = purpose === "LESSON_VIDEO";
  const inputId = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [localPreview, setLocalPreview] = useState<string>();
  const [showUrl, setShowUrl] = useState(false);

  useEffect(() => () => { if (localPreview) URL.revokeObjectURL(localPreview); }, [localPreview]);

  async function pick(file: File | undefined) {
    if (!file) return;
    const problem = checkFile(file, video);
    if (problem) { setPhase({ kind: "error", message: problem }); return; }
    setLocalPreview(video ? undefined : URL.createObjectURL(file));
    setPhase({ kind: "uploading", name: file.name, bytes: file.size });
    try {
      const up = await uploadFile(file, purpose);
      onChange(up.url, up);
      setPhase({ kind: "done", bytes: up.bytes ?? file.size });
      setLocalPreview(undefined);
    } catch (e) {
      setPhase({ kind: "error", message: errorMessage(e) });
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  const uploading = phase.kind === "uploading";
  const preview = localPreview ?? value;
  const limit = video ? "mp4 · 500MB까지" : "jpg · png · webp · heic · 10MB까지";
  const thumb = compact ? "size-14" : "size-20";

  return (
    <div className="space-y-2">
      <div className="flex items-start gap-3">
        <div className={cx("relative shrink-0 overflow-hidden rounded-[12px] border border-line bg-stone", thumb)}>
          {preview && !video && <img src={preview} alt={`${label} 미리보기`} className="size-full object-cover" />}
          {preview && video && <video src={preview} className="size-full object-cover" muted preload="metadata" aria-label={`${label} 미리보기`} />}
          {!preview && <span className="flex size-full items-center justify-center text-[12px] text-muted">{video ? "영상 없음" : "사진 없음"}</span>}
          {uploading && (
            <span className="absolute inset-0 flex items-center justify-center bg-ink/45">
              <span className="size-5 animate-spin rounded-full border-2 border-white border-t-transparent" aria-hidden />
            </span>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <input
            ref={fileRef}
            id={inputId}
            type="file"
            className="sr-only"
            accept={video ? "video/mp4,.mp4" : "image/jpeg,image/png,image/webp,image/heic,.heic,.heif"}
            disabled={disabled || uploading}
            onChange={(e) => pick(e.target.files?.[0])}
          />
          <div className="flex flex-wrap items-center gap-2">
            <label
              htmlFor={inputId}
              className={cx(
                "inline-flex min-h-12 cursor-pointer items-center justify-center rounded-full border border-line bg-white px-4 text-[14px] font-semibold hover:bg-stone",
                (disabled || uploading) && "pointer-events-none opacity-50",
              )}
            >
              {uploading ? "올리는 중…" : value ? `${label} 바꾸기` : `${label} 올리기`}
            </label>
            {value && !uploading && (
              <button type="button" disabled={disabled} className="min-h-12 rounded-full px-3 text-[13px] font-semibold text-muted hover:bg-stone" onClick={() => { onChange(""); setPhase({ kind: "idle" }); }}>
                지우기
              </button>
            )}
            {allowUrl && (
              <button type="button" disabled={disabled} className="min-h-12 rounded-full px-3 text-[13px] font-semibold text-muted underline-offset-2 hover:underline" onClick={() => setShowUrl((v) => !v)}>
                {showUrl ? "주소 입력 닫기" : "주소로 넣기"}
              </button>
            )}
          </div>
          <p className="help" aria-live="polite">
            {phase.kind === "uploading" && <>올리는 중: {phase.name} ({bytesLabel(phase.bytes)}){video && " · 큰 영상은 몇 분 걸릴 수 있어요."}</>}
            {phase.kind === "done" && <span className="font-semibold text-olive">올렸어요 ({bytesLabel(phase.bytes)})</span>}
            {phase.kind === "idle" && limit}
          </p>
          {phase.kind === "error" && <p className="mt-1 text-[12px] font-semibold text-ink underline decoration-ink/40" role="alert">{phase.message}</p>}
        </div>
      </div>
      {allowUrl && showUrl && (
        <input
          className="input"
          type="url"
          value={value}
          disabled={disabled}
          aria-label={`${label} 주소`}
          onChange={(e) => onChange(e.target.value)}
          placeholder="https://"
        />
      )}
    </div>
  );
}

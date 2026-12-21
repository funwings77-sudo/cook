"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { ExtractJob, ExtractPhotoMode, ExtractResult, ImportResult, RecipeDraft } from "@sotdam/shared";
import { t, localized } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/hooks";
import { uploadFile } from "@/lib/upload";
import { PHOTO_MAX, VIDEO_MAX_BYTES, VIDEO_MAX_SECONDS, clock, compressPhoto, isVideoLink, uploadExtractVideo, videoDuration } from "@/lib/extractMedia";
import { Chip, PrimaryButton, Screen, SecondaryButton, inputCls } from "@/components/ui";
import { LoginPrompt, Skeleton } from "@/components/states";
import { ResultCard } from "@/components/Cards";
import { ActionError, FilePick, PageHead, useAction } from "@/components/v3ui";
import { XIcon } from "@/components/Icons";
import { RecipeEditor, emptyDraft, type IngredientHint } from "../RecipeEditor";
import { ExtractReview, hintsOf } from "./ExtractReview";

type Tab = "PHOTO" | "VIDEO" | "URL" | "TEXT";
const tabLabel: Record<Tab, string> = localized({ PHOTO: "사진·촬영", VIDEO: "영상", URL: "링크", TEXT: "글" });
const modeLabel: Record<ExtractPhotoMode, string> = localized({ AUTO: "알아서", DISH: "완성된 요리", WRITTEN: "손글씨·책" });
const engineLabel: Record<ImportResult["engine"], string> = localized({ STRUCTURED_DATA: "웹페이지 정보로 읽었어요", RULES: "규칙으로 읽었어요", AI: "AI가 읽었어요" });

type Photo = { file: File; url: string };
type Phase =
  | { kind: "input" }
  | { kind: "running"; job?: ExtractJob; uploadPct?: number }
  | { kind: "review"; result: ExtractResult }
  | { kind: "edit"; draft: RecipeDraft; plain?: ImportResult; hints?: { ingredients: Record<string, IngredientHint>; steps: Record<string, string> } };

const sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

/** 읽는 중인 작업(다른 화면에 다녀와도 이어서 보여 준다 · 서버는 끝난 결과를 1시간 둔다) */
const JOB_KEY = "sotdam.extractJob";
type SavedJob = { id: string; tab: Tab };
function saveJob(v: SavedJob | null) {
  try { if (v) sessionStorage.setItem(JOB_KEY, JSON.stringify(v)); else sessionStorage.removeItem(JOB_KEY); } catch { /* 저장 못 해도 진행 */ }
}
function loadJob(): SavedJob | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(JOB_KEY) ?? "null") as SavedJob | null;
    return v && typeof v.id === "string" && ["PHOTO", "VIDEO", "URL"].includes(v.tab) ? v : null;
  } catch { return null; }
}

export function ImportClient() {
  const { user, ready } = useAuth();
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("PHOTO");
  const [phase, setPhase] = useState<Phase>({ kind: "input" });
  const [url, setUrl] = useState("");
  const [text, setText] = useState("");
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [uploadIds, setUploadIds] = useState<string[]>([]);
  const [mode, setMode] = useState<ExtractPhotoMode>("AUTO");
  const [hint, setHint] = useState("");
  const [video, setVideo] = useState<{ file: File; seconds: number | null } | null>(null);
  const imp = useAction();
  const save = useAction();
  const usage = useAsync(() => api.ai.usage(), [user?.id], ready && !!user);
  const alive = useRef(true);
  const runId = useRef(0);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => () => { alive.current = false; abort.current?.abort(); photos.forEach((p) => URL.revokeObjectURL(p.url)); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /** 작업이 끝날 때까지 진행 상황을 묻는다(1.5초마다 · 최대 12분) */
  async function follow(start: ExtractJob, id: number): Promise<ExtractResult | undefined> {
    let job = start;
    const until = Date.now() + 12 * 60 * 1000;
    while (job.status === "QUEUED" || job.status === "RUNNING") {
      if (!alive.current || runId.current !== id) return undefined; // 그만 기다리기 · 화면을 떠남
      setPhase({ kind: "running", job });
      if (Date.now() > until) throw new Error(t("너무 오래 걸려요. 잠시 뒤 다시 해 주세요."));
      await sleep(1500);
      job = await api.myRecipes.extractJob(job.id);
    }
    if (job.status !== "DONE" || !job.result) throw new Error(job.errorMessage || t("레시피를 읽지 못했어요."));
    return job.result;
  }

  /** fallback: 실패하면 돌아갈 화면(다시 만들기는 앞 결과로) */
  async function runExtract(start: () => Promise<ExtractJob>, fallback: Phase = { kind: "input" }, forTab: Tab = tab) {
    const id = ++runId.current;
    setPhase({ kind: "running" });
    const r = await imp.run(async () => {
      const job = await start();
      saveJob({ id: job.id, tab: forTab });
      return runId.current === id ? follow(job, id) : undefined;
    });
    if (!alive.current) return; // 화면을 떠났으면 작업을 기억해 둔다(돌아오면 이어서)
    if (runId.current !== id) return;
    saveJob(null);
    usage.reload();
    setPhase(r ? { kind: "review", result: r } : fallback);
  }

  // 읽던 작업이 있으면 이어서 보여 준다(사라졌으면 조용히 잊는다)
  const resumed = useRef(false);
  useEffect(() => {
    if (!ready || !user || resumed.current) return;
    resumed.current = true;
    const saved = loadJob();
    if (!saved) return;
    setTab(saved.tab);
    api.myRecipes.extractJob(saved.id)
      .then((job) => { if (alive.current) void runExtract(() => Promise.resolve(job), { kind: "input" }, saved.tab); })
      .catch(() => saveJob(null));
  }, [ready, user]); // eslint-disable-line react-hooks/exhaustive-deps

  async function addPhotos(files: File[]) {
    imp.clear();
    const room = PHOTO_MAX - photos.length;
    if (room <= 0) { imp.setError(new Error(t("사진은 {n}장까지 고를 수 있어요.", { n: PHOTO_MAX }))); return; }
    const picked = files.slice(0, room);
    const out: Photo[] = [];
    for (const f of picked) {
      try { const c = await compressPhoto(f); out.push({ file: c, url: URL.createObjectURL(c) }); }
      catch (e) { imp.setError(e); }
    }
    if (files.length > room) imp.setError(new Error(t("사진은 {n}장까지 고를 수 있어요.", { n: PHOTO_MAX })));
    setPhotos((ps) => [...ps, ...out]);
    setUploadIds([]);
  }

  function removePhoto(i: number) {
    setPhotos((ps) => { URL.revokeObjectURL(ps[i].url); return ps.filter((_, n) => n !== i); });
    setUploadIds([]);
  }

  async function pickVideo(f: File) {
    imp.clear();
    if (f.size > VIDEO_MAX_BYTES) { imp.setError(new Error(t("영상은 300MB까지 올릴 수 있어요. 요리 부분만 잘라 주세요."))); return; }
    const seconds = await videoDuration(f);
    if (seconds !== null && seconds > VIDEO_MAX_SECONDS + 5) { imp.setError(new Error(t("영상은 15분까지 읽을 수 있어요. 요리 부분만 잘라 주세요."))); return; }
    setVideo({ file: f, seconds });
  }

  async function photosRun(dishHint: string, fallback?: Phase) {
    await runExtract(async () => {
      let ids = uploadIds;
      if (ids.length !== photos.length) {
        ids = [];
        for (const p of photos) ids.push((await uploadFile(p.file, "IMPORT_IMAGE")).id);
        setUploadIds(ids);
      }
      return api.myRecipes.extractPhotos({ uploadIds: ids, mode, dishHint: dishHint || undefined });
    }, fallback);
  }

  async function run() {
    imp.clear();
    if (tab === "PHOTO") return photosRun(hint.trim());
    if (tab === "VIDEO") {
      if (!video) return;
      abort.current = new AbortController();
      const signal = abort.current.signal;
      return runExtract(() => uploadExtractVideo(video.file, hint, (pct) => { if (!signal.aborted) setPhase({ kind: "running", uploadPct: pct }); }, signal));
    }
    if (tab === "URL" && isVideoLink(url)) return runExtract(() => api.myRecipes.extractLink({ url: url.trim(), dishHint: hint.trim() || undefined }));
    const res = await imp.run(() => (tab === "URL" ? api.myRecipes.import({ url: url.trim() }) : api.myRecipes.import({ text: text.trim() })));
    if (res) setPhase({ kind: "edit", draft: res.draft, plain: res });
  }

  async function onSave(d: RecipeDraft) {
    const r = await save.run(() => api.myRecipes.create(d));
    if (r) router.push(`/recipes/${r.slug}`);
  }

  function restart() {
    saveJob(null);
    runId.current++;
    abort.current?.abort();
    setPhase({ kind: "input" });
    imp.clear();
  }

  const videoLink = tab === "URL" && isVideoLink(url);
  const canRun = tab === "PHOTO" ? photos.length > 0 : tab === "VIDEO" ? !!video
    : tab === "URL" ? /^https?:\/\/\S+$/.test(url.trim()) : text.trim().length > 10;
  const u = usage.data?.import;
  const uv = usage.data?.importVideo;
  const left = (x?: { used: number; limit: number }) => x ? ` ${t("이번 달 {left}번 더 쓸 수 있어요({used}/{limit}).", { left: Math.max(0, x.limit - x.used), used: x.used, limit: x.limit })}` : "";

  return (
    <Screen className="max-w-2xl">
      <PageHead title={t("가져오기")} back="/me/recipes" soft={t("사진·영상·링크에서")} strong={t("레시피 가져오기")}
        sub={t("요리 사진, 손글씨·책 사진, 요리 영상, 영상 링크에서 재료와 순서를 읽어 와요.")} />
      {!ready ? <Skeleton className="mt-6 h-64" /> : !user ? <div className="mt-6"><LoginPrompt what={t("레시피를 가져올 수 있어요")} next="/me/recipes/new" /></div>
        : phase.kind === "running" ? (
          <RunningView phase={phase} source={tab} onCancel={restart} />
        ) : phase.kind === "review" ? (
          <div className="mt-6">
            <ExtractReview result={phase.result} retrying={imp.busy}
              onRetry={phase.result.canRetryWithHint ? (h) => { if (h.length >= 2) void photosRun(h, phase); } : undefined}
              onConfirm={(r) => setPhase({ kind: "edit", draft: r.draft, hints: hintsOf(r) })} />
            <ActionError error={imp.error} className="mt-3" limitText={t("사진·링크 가져오기를 이번 달에 쓸 수 있는 만큼 다 썼어요.")} />
            <button type="button" onClick={restart} className="mt-3 min-h-12 w-full font-bold text-muted">{t("처음부터 다시")}</button>
          </div>
        ) : phase.kind === "edit" ? (
          <div className="mt-6">
            {phase.plain && (
              <ResultCard emoji="📥" title={t("읽어 왔어요. 맞는지 확인하고 고쳐요")} summary={engineLabel[phase.plain.engine]} className="mb-6">
                {phase.plain.warnings.length > 0 && <ul className="list-disc space-y-1 pl-5 text-[14px]">{phase.plain.warnings.map((w, i) => <li key={i}>{t(w)}</li>)}</ul>}
              </ResultCard>
            )}
            {phase.hints && <p className="mb-4 text-[13px] text-muted">{t("재료 아래 표시는 어디서 읽었는지예요. '추정'은 분량을 꼭 확인해 주세요. 고치면 표시가 사라져요.")}</p>}
            <RecipeEditor initial={phase.draft} onSave={onSave} busy={save.busy} error={save.error} ingredientHints={phase.hints?.ingredients} stepHints={phase.hints?.steps} />
            <button type="button" onClick={restart} className="mt-3 min-h-12 w-full font-bold text-muted">{t("처음부터 다시")}</button>
          </div>
        ) : (
          <div className="mt-6">
            <div className="grid grid-cols-4 gap-2" role="tablist" aria-label={t("가져올 곳")}>
              {(Object.keys(tabLabel) as Tab[]).map((tb) => (
                <button key={tb} type="button" role="tab" aria-selected={tab === tb} onClick={() => { setTab(tb); imp.clear(); }}
                  className={`min-h-12 rounded-full text-[15px] font-bold ${tab === tb ? "bg-sage text-on-sage" : "bg-stone"}`}>{tabLabel[tb]}</button>
              ))}
            </div>
            <div className="mt-4 space-y-3" role="tabpanel">
              {tab === "PHOTO" && (
                <>
                  <div className="flex flex-wrap gap-2">
                    <CameraPick accept="image/*" capture label={`📷 ${t("촬영하기")}`} onPick={addPhotos} disabled={photos.length >= PHOTO_MAX} />
                    <FilePick accept="image/*" multiple label={`🖼️ ${t("앨범에서 고르기")}`} onPick={addPhotos} disabled={photos.length >= PHOTO_MAX} />
                  </div>
                  {photos.length > 0 && (
                    <ul className="grid grid-cols-4 gap-2" aria-label={t("고른 사진")}>
                      {photos.map((p, i) => (
                        <li key={p.url} className="relative aspect-square overflow-hidden rounded-[14px] bg-stone">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={p.url} alt={t("사진 {n}", { n: i + 1 })} className="h-full w-full object-cover" />
                          <button type="button" onClick={() => removePhoto(i)} aria-label={t("사진 {n} 빼기", { n: i + 1 })}
                            className="absolute right-1 top-1 flex h-8 w-8 items-center justify-center rounded-full bg-black/55 text-white"><XIcon size={16} /></button>
                        </li>
                      ))}
                    </ul>
                  )}
                  <p className="text-[13px] text-muted">{t("{n}/{max}장 · 여러 장이면 함께 읽어요(예: 완성 사진 + 재료 사진, 책 두 쪽).", { n: photos.length, max: PHOTO_MAX })}</p>
                  <fieldset>
                    <legend className="mb-1 text-[15px] font-bold">{t("어떤 사진인가요")}</legend>
                    <div className="flex flex-wrap gap-2">
                      {(Object.keys(modeLabel) as ExtractPhotoMode[]).map((m) => <Chip key={m} selected={mode === m} onClick={() => setMode(m)}>{modeLabel[m]}</Chip>)}
                    </div>
                  </fieldset>
                  <HintInput value={hint} onChange={setHint} />
                  <ul className="list-disc space-y-0.5 pl-5 text-[13px] text-muted">
                    <li>{t("완성 요리: 밝은 곳에서, 그릇 전체가 나오게 위에서 비스듬히 찍으면 재료와 썬 모양까지 잘 읽어요.")}</li>
                    <li>{t("손글씨·책: 글자가 화면을 꽉 채우게, 그림자 없이 똑바로 찍어 주세요.")}</li>
                  </ul>
                  <p className="text-[13px] text-muted">{t("AI가 사진 종류를 먼저 알아본 뒤, 적힌 글은 그대로 옮기고 요리 사진은 보이는 재료로 레시피를 짜요.")}{left(u)}</p>
                </>
              )}
              {tab === "VIDEO" && (
                <>
                  <div className="flex flex-wrap gap-2">
                    <CameraPick accept="video/*" capture label={`🎥 ${t("영상 찍기")}`} onPick={(fs) => pickVideo(fs[0])} />
                    <FilePick accept="video/mp4,video/quicktime,video/webm,video/*" label={`🎞️ ${video ? t("다른 영상 고르기") : t("영상 고르기")}`} onPick={(fs) => pickVideo(fs[0])} />
                  </div>
                  {video && (
                    <p className="rounded-[14px] bg-stone px-4 py-3 text-[14px]">
                      <b className="break-all">{video.file.name}</b><br />
                      <span className="text-muted">{(video.file.size / 1024 / 1024).toFixed(1)}MB{video.seconds !== null ? ` · ${clock(video.seconds)}` : ""}</span>
                    </p>
                  )}
                  <HintInput value={hint} onChange={setHint} />
                  <p className="text-[13px] text-muted">
                    {t("15분 · 300MB까지. 장면이 바뀌는 곳을 골라 보고, 영상 속 말을 받아 적어 분량과 순서를 맞춰요. 단계마다 영상의 몇 분 몇 초인지 표시해요. 다 읽은 영상은 바로 지워요.")}{left(uv)}
                  </p>
                </>
              )}
              {tab === "URL" && (
                <>
                  <label className="block"><span className="mb-1 block text-[15px] font-bold">{t("레시피 · 영상 주소")}</span>
                    <input className={inputCls} type="url" inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" /></label>
                  {videoLink && <HintInput value={hint} onChange={setHint} />}
                  <p className="text-[13px] text-muted">
                    {videoLink
                      ? t("영상 링크예요. 영상은 내려받지 않고 제목·설명란·대표 장면만 읽어요. 설명란에 레시피 페이지 링크가 있으면 그 재료와 분량도 함께 읽어요.") + left(u)
                      : t("웹페이지에 담긴 재료·분량·순서 정보만 읽어요. 사진은 가져오지 않고 원문 링크를 남겨요. 영상 공유 링크도 넣을 수 있어요.")}
                  </p>
                </>
              )}
              {tab === "TEXT" && (
                <label className="block"><span className="mb-1 block text-[15px] font-bold">{t("레시피 글")}</span>
                  <textarea rows={10} value={text} onChange={(e) => setText(e.target.value)} placeholder={t("재료\n두부 1모\n된장 2큰술\n\n만드는 법\n1. 물을 끓여요")}
                    className="w-full rounded-[14px] border border-line bg-stone p-4 text-[16px] outline-none focus:border-fg" /></label>
              )}
              <ActionError error={imp.error}
                limitText={tab === "VIDEO" ? t("영상 가져오기를 이번 달에 쓸 수 있는 만큼 다 썼어요.") : t("사진·링크 가져오기를 이번 달에 쓸 수 있는 만큼 다 썼어요.")}
                planReason={t("사진·영상으로 가져오기는 구독하면 더 많이 쓸 수 있어요.")} />
              <PrimaryButton onClick={run} disabled={imp.busy || !canRun}>{imp.busy ? t("읽는 중…") : t("가져오기")}</PrimaryButton>
              <SecondaryButton onClick={() => setPhase({ kind: "edit", draft: emptyDraft() })} className="w-full">{t("직접 쓰기")}</SecondaryButton>
            </div>
            <p className="mt-6 text-[13px] text-muted">{t("가져온 레시피는 나만 볼 수 있어요. 공개하거나 판매할 수 없어요.")}</p>
          </div>
        )}
    </Screen>
  );
}

function HintInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <label className="block"><span className="mb-1 block text-[15px] font-bold">{t("요리 이름(선택)")}</span>
      <input className={inputCls} value={value} maxLength={60} onChange={(e) => onChange(e.target.value)} placeholder={t("알면 적어 주세요. 더 정확해져요 · 예: 김치찌개")} /></label>
  );
}

/** 휴대폰에서 바로 카메라를 여는 고르기(capture). 컴퓨터에서는 파일 고르기와 같다 */
function CameraPick({ accept, label, onPick, disabled, capture }: { accept: string; label: string; onPick: (files: File[]) => void; disabled?: boolean; capture?: boolean }) {
  return (
    <label className={`inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-full bg-sage px-5 text-[15px] font-bold text-on-sage ${disabled ? "pointer-events-none opacity-50" : ""}`}>
      {label}
      <input type="file" accept={accept} capture={capture ? "environment" : undefined} className="sr-only" disabled={disabled}
        onChange={(e) => { const fs = Array.from(e.target.files ?? []); e.target.value = ""; if (fs.length) onPick(fs); }} />
    </label>
  );
}

function RunningView({ phase, source, onCancel }: { phase: Extract<Phase, { kind: "running" }>; source: Tab; onCancel: () => void }) {
  const uploading = phase.uploadPct !== undefined && !phase.job;
  const pct = uploading ? phase.uploadPct! : phase.job?.progress ?? 3;
  const stage = uploading ? t("영상을 올리는 중 {pct}%", { pct: phase.uploadPct! }) : phase.job ? t(phase.job.stage) : t("준비하는 중");
  return (
    <section className="glass mt-6 rounded-[18px] p-6" aria-live="polite" aria-busy="true">
      <p className="text-[17px] font-bold">{stage}</p>
      <div className="mt-4 h-3 overflow-hidden rounded-full bg-stone" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
        <div className="h-full rounded-full bg-sage transition-all duration-700" style={{ width: `${Math.max(3, pct)}%` }} />
      </div>
      <p className="mt-3 text-[13px] text-muted">
        {source === "VIDEO" ? t("영상은 길이에 따라 1~4분쯤 걸려요. 이 화면을 열어 두세요.") : t("보통 30초~1분쯤 걸려요.")}
      </p>
      <button type="button" onClick={onCancel} className="mt-4 min-h-12 w-full font-bold text-muted">{uploading ? t("올리기 멈추기") : t("기다리지 않고 처음으로")}</button>
    </section>
  );
}

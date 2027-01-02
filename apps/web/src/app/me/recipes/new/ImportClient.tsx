"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { ExtractJob, ExtractPhotoMode, ExtractResult, ImportResult, RecipeDraft } from "@sotdam/shared";
import { t, tk, localized, type IconKey } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/hooks";
import { uploadFile } from "@/lib/upload";
import { PHOTO_MAX, VIDEO_MAX_BYTES, VIDEO_MAX_SECONDS, clock, compressPhoto, isVideoLink, uploadExtractVideo, videoDuration } from "@/lib/extractMedia";
import { Chip, Note, PrimaryButton, Screen, SecondaryButton, inputCls } from "@/components/ui";
import { LoginPrompt, Skeleton } from "@/components/states";
import { ResultCard } from "@/components/Cards";
import { ActionError, FilePick, PageHead, useAction } from "@/components/v3ui";
import { Glyph, Ic, XIcon } from "@/components/Icons";
import { RecipeEditor, emptyDraft, type IngredientHint } from "../RecipeEditor";
import { ExtractReview, hintsOf } from "./ExtractReview";

type Tab = "PHOTO" | "VIDEO" | "URL" | "TEXT";
const tabLabel: Record<Tab, string> = localized({ PHOTO: "사진·촬영", VIDEO: "영상", URL: "링크", TEXT: "글" });
const modeLabel: Record<ExtractPhotoMode, string> = localized({ AUTO: "알아서", DISH: "완성된 요리", WRITTEN: "손글씨·책" });
const engineLabel: Record<ImportResult["engine"], string> = localized({ STRUCTURED_DATA: "웹페이지 정보로 읽었어요", RULES: "규칙으로 읽었어요", AI: "AI가 읽었어요" });

/** 서버가 보내는 안내 문장(화면에서 t()로 번역 — 여기 적어 두어야 번역 열쇠로 모인다) */
export const IMPORT_TEXTS = [
  tk("전체 시간이 적혀 있지 않아 순서에 적힌 시간을 더했어요"),
  tk("요리 이름을 찾지 못했어요. 이름을 적어 주세요"),
  tk("분량이 적혀 있지 않은 재료는 빈칸으로 뒀어요"),
  tk("재료를 찾지 못했어요. '재료' 줄 아래에 한 줄에 하나씩 적으면 잘 읽어요"),
  tk("만드는 순서를 찾지 못했어요. '1.' '2.'처럼 번호를 붙여 주세요"),
  tk("사진은 가져오지 않아요. 원문 링크를 함께 저장해요"),
] as const;

/** 공유한 글("제목 https://…")에서 주소만 */
const linkIn = (s: string) => s.match(/https?:\/\/[^\s<>"']+/)?.[0].replace(/[),.\]]+$/, "") ?? s.trim();

type Photo = { file: File; url: string };
type Phase =
  | { kind: "input" }
  | { kind: "running"; job?: ExtractJob; uploadPct?: number }
  | { kind: "local"; pct: number; label: string; preview?: string }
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

const tabIcon: Record<Tab, IconKey> = { PHOTO: "camera", VIDEO: "film", URL: "link", TEXT: "pencil" };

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
  const [ocrNote, setOcrNote] = useState<string | null>(null);
  const [video, setVideo] = useState<{ file: File; seconds: number | null } | null>(null);
  const imp = useAction();
  const save = useAction();
  const usage = useAsync(() => api.ai.usage(), [user?.id], ready && !!user);
  const alive = useRef(true);
  const runId = useRef(0);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    alive.current = true; // 개발 모드(StrictMode)는 붙였다 뗐다 다시 붙이므로 다시 켠다
    return () => { alive.current = false; abort.current?.abort(); };
  }, []);
  const photosRef = useRef(photos);
  photosRef.current = photos;
  useEffect(() => () => photosRef.current.forEach((p) => URL.revokeObjectURL(p.url)), []);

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

  /** AI 없이 손글씨 · 책 사진: 기기 안에서 글자를 읽어 '글' 탭에 넣는다(틀린 글자를 고친 뒤 가져오기) */
  async function ocrRun() {
    abort.current = new AbortController();
    const signal = abort.current.signal;
    setPhase({ kind: "local", pct: 0, label: t("글자 인식 도구를 준비하는 중") });
    try {
      const { recognize } = await import("@/lib/ocr");
      const r = await recognize(photos.map((p) => p.file), (p) => { if (alive.current && !signal.aborted) setPhase({ kind: "local", pct: p.pct, label: p.label }); }, signal);
      if (!alive.current || signal.aborted) return;
      setPhase({ kind: "input" });
      if (r.text.replace(/\s/g, "").length < 10) {
        setOcrNote(t("사진에서 글자를 거의 찾지 못했어요. 글자가 화면을 꽉 채우게, 그림자 없이 다시 찍어 주세요."));
        return;
      }
      setText(r.text);
      setTab("TEXT");
      setOcrNote((r.confidence < 60
        ? t("사진에서 읽은 글이에요. 손글씨라 틀린 글자가 많을 수 있어요. 고친 뒤 가져오기를 눌러 주세요.")
        : t("사진에서 읽은 글이에요. 틀린 글자가 없는지 보고 가져오기를 눌러 주세요."))
        + (r.fixes > 0 ? " " + t("요리 낱말 사전으로 {n}곳을 고쳤어요.", { n: r.fixes }) : ""));
    } catch (e) {
      if (!alive.current || signal.aborted) return;
      setPhase({ kind: "input" });
      setOcrNote(t("글자 인식 도구를 불러오지 못했어요. 인터넷 연결을 확인하고 다시 해 주세요."));
      console.warn("ocr failed", e instanceof Error ? e.name : "unknown");
    }
  }

  /** AI · 서버 받아쓰기가 없을 때 영상: 이 기기에서 Whisper 로 받아 적고, 글만 서버로 보내 규칙으로 나눈다 */
  async function whisperRun() {
    if (!video) return;
    abort.current = new AbortController();
    const signal = abort.current.signal;
    setPhase({ kind: "local", pct: 0, label: t("영상에서 소리를 꺼내는 중") });
    let segments: { start: number; end: number; text: string }[];
    let seconds: number;
    try {
      const { transcribe } = await import("@/lib/speech");
      const r = await transcribe(video.file, (p) => { if (alive.current && !signal.aborted) setPhase({ kind: "local", pct: p.pct, label: p.label, preview: p.preview }); }, signal);
      segments = r.segments; seconds = r.seconds;
    } catch (e) {
      if (!alive.current || signal.aborted) return;
      setPhase({ kind: "input" });
      const code = e instanceof Error ? e.message : "";
      setOcrNote(code === "NO_AUDIO" ? t("이 영상에서 소리를 꺼내지 못했어요. 소리가 있는 mp4·webm 영상으로 해 보거나, 요리 이름을 적어 주세요.")
        : code === "TOO_LONG" ? t("영상은 15분까지 읽을 수 있어요. 요리 부분만 잘라 올려 주세요.")
        : t("기기 안 받아쓰기를 하지 못했어요. 인터넷 연결을 확인하고 다시 해 주세요."));
      console.warn("whisper failed", e instanceof Error ? e.name : "unknown");
      return;
    }
    if (!alive.current || signal.aborted) return;
    if (!segments.length) {
      setPhase({ kind: "input" });
      setOcrNote(t("영상에서 알아들을 수 있는 말이 없었어요. 말로 설명하는 요리 영상인지 확인하거나, 요리 이름을 적어 주세요."));
      return;
    }
    return runExtract(() => api.myRecipes.extractTranscript({ segments, durationSeconds: seconds, dishHint: hint.trim() || undefined }));
  }

  async function run() {
    imp.clear();
    setOcrNote(null);
    if (tab === "VIDEO" && noAi && !speech && browserSpeech) return whisperRun();
    if (tab === "PHOTO" && noAi && mode === "WRITTEN") return ocrRun();
    if (tab === "PHOTO") return photosRun(hint.trim());
    if (tab === "VIDEO") {
      if (!video) return;
      abort.current = new AbortController();
      const signal = abort.current.signal;
      return runExtract(() => uploadExtractVideo(video.file, hint, (pct) => { if (!signal.aborted) setPhase({ kind: "running", uploadPct: pct }); }, signal));
    }
    if (tab === "URL" && isVideoLink(url)) return runExtract(() => api.myRecipes.extractLink({ url: url.trim(), dishHint: hint.trim() || undefined }));
    // 글 칸에 주소만 붙여 넣었으면 링크로 읽는다
    const onlyLink = tab === "TEXT" && /^https?:\/\/\S+$/.test(text.trim());
    if (onlyLink && isVideoLink(text.trim())) { setUrl(text.trim()); setTab("URL"); return runExtract(() => api.myRecipes.extractLink({ url: text.trim() }), { kind: "input" }, "URL"); }
    const res = await imp.run(() => (tab === "URL" || onlyLink ? api.myRecipes.import({ url: onlyLink ? text.trim() : url.trim() }) : api.myRecipes.import({ text: text.trim() })));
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
  const noAi = usage.data?.aiReady === false;
  const speech = noAi && usage.data?.speechReady === true;
  const [browserSpeech, setBrowserSpeech] = useState(false);
  useEffect(() => { void import("@/lib/speech").then((m) => setBrowserSpeech(m.speechSupported())); }, []);
  const anySpeech = speech || browserSpeech;
  const needName = noAi && ((tab === "VIDEO" && !anySpeech) || (tab === "PHOTO" && mode !== "WRITTEN")) && hint.trim().length < 2;
  const canRun = needName ? false : tab === "PHOTO" ? photos.length > 0 : tab === "VIDEO" ? !!video
    : tab === "URL" ? /^https?:\/\/\S+$/.test(url.trim()) : text.trim().length > 10;
  const u = usage.data?.import;
  const uv = usage.data?.importVideo;
  const left = (x?: { used: number; limit: number }) => x ? ` ${t("이번 달 {left}번 더 쓸 수 있어요({used}/{limit}).", { left: Math.max(0, x.limit - x.used), used: x.used, limit: x.limit })}` : "";

  return (
    <Screen className="max-w-2xl">
      <PageHead title={t("가져오기")} back="/me/recipes" soft={t("사진·영상·링크에서")} strong={t("레시피 가져오기")}
        sub={t("요리 사진, 손글씨·책 사진, 요리 영상, 영상 링크에서 재료와 순서를 읽어 와요.")} />
      {!ready ? <Skeleton className="mt-6 h-64" /> : !user ? <div className="mt-6"><LoginPrompt what={t("레시피를 가져올 수 있어요")} next="/me/recipes/new" /></div>
        : phase.kind === "local" ? (
          <div className="mt-6 card p-[18px]" role="status" aria-live="polite">
            <p className="text-[16px] font-bold">{phase.label}</p>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-line" aria-hidden><div className="h-full bg-sage transition-[width]" style={{ width: `${phase.pct}%` }} /></div>
            {phase.preview && <p className="mt-3 line-clamp-2 text-[14px] text-muted">“{phase.preview}”</p>}
            <p className="mt-2 text-[13px] text-muted">{tab === "VIDEO" ? t("영상과 소리는 이 기기 안에서만 받아 적고 서버로 보내지 않아요.") : t("사진은 이 기기 안에서만 읽고 서버로 보내지 않아요.")}</p>
            <button type="button" onClick={restart} className="mt-3 min-h-12 w-full font-bold text-muted">{t("그만두기")}</button>
          </div>
        ) : phase.kind === "running" ? (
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
            <RecipeEditor initial={phase.draft} onSave={onSave} busy={save.busy} error={save.error} ingredientHints={phase.hints?.ingredients} stepHints={phase.hints?.steps} leftover={phase.plain?.leftover} />
            <button type="button" onClick={restart} className="mt-3 min-h-12 w-full font-bold text-muted">{t("처음부터 다시")}</button>
          </div>
        ) : (
          <div className="mt-6">
            <div className="grid grid-cols-2 gap-2" role="tablist" aria-label={t("가져올 곳")}>
              {(Object.keys(tabLabel) as Tab[]).map((tb) => (
                <button key={tb} type="button" role="tab" aria-selected={tab === tb} onClick={() => { setTab(tb); imp.clear(); setOcrNote(null); }}
                  className={`sd-press flex flex-col gap-[18px] rounded-[22px] border p-[17px] text-left text-[17px] font-semibold leading-6 ${tab === tb ? "border-sage bg-sd-brand-weak" : "border-transparent bg-stone"}`}>
                  <Ic name={tabIcon[tb]} size={26} exact />{tabLabel[tb]}</button>
              ))}
            </div>
            <div className="mt-[22px] space-y-3.5" role="tabpanel">
              {noAi && tab !== "TEXT" && (
                <p className="rounded-[18px] bg-stone px-4 py-[15px] text-[14px] leading-[21px]">
                  {tab === "URL"
                    ? t("지금은 AI 없이 동작해요. 영상 링크는 설명란에 적힌 재료와 순서를 규칙으로 나눠 읽어요.")
                    : tab === "VIDEO" && !speech && browserSpeech
                      ? t("지금은 AI 없이 동작해요. 영상 속 말을 이 기기 안에서 받아 적어 재료·분량·순서를 나눠요. 처음 한 번 음성 인식 모델(약 80MB)을 내려받고, 휴대폰에서는 몇 분 걸릴 수 있어요.")
                      : tab === "VIDEO" && speech
                      ? t("지금은 AI 없이 동작해요. 영상 속 말을 받아 적어 재료·분량·순서를 나눠요. 화면은 보지 않으니 말로 하지 않은 재료는 빠질 수 있어요.")
                      : tab === "PHOTO" && mode === "WRITTEN"
                      ? t("지금은 AI 없이 동작해요. 손글씨·책 사진은 이 기기 안에서 글자를 읽어 '글' 탭에 넣어 드려요. 틀린 글자를 고친 뒤 가져오세요.")
                      : t("지금은 AI 없이 동작해요. 사진·영상 내용은 읽지 못하니 요리 이름을 꼭 적어 주세요. 솥담의 같은 요리 레시피로 초안을 만들어요.")}
                </p>
              )}
              {tab === "PHOTO" && (
                <>
                  <div className="flex flex-wrap gap-2">
                    <CameraPick accept="image/*" capture icon="📷" label={t("촬영하기")} onPick={addPhotos} disabled={photos.length >= PHOTO_MAX} />
                    <FilePick accept="image/*" multiple icon="🖼️" label={t("앨범에서 고르기")} onPick={addPhotos} disabled={photos.length >= PHOTO_MAX} />
                  </div>
                  {photos.length > 0 && (
                    <ul className="grid grid-cols-4 gap-2" aria-label={t("고른 사진")}>
                      {photos.map((p, i) => (
                        <li key={p.url} className="relative aspect-square overflow-hidden rounded-[14px] bg-stone">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={p.url} alt={t("사진 {n}", { n: i + 1 })} className="h-full w-full object-cover" />
                          <button type="button" onClick={() => removePhoto(i)} aria-label={t("사진 {n} 빼기", { n: i + 1 })}
                            className="absolute right-1 top-1 flex h-8 w-8 items-center justify-center rounded-[9px] bg-black/55 text-white"><XIcon size={16} /></button>
                        </li>
                      ))}
                    </ul>
                  )}
                  <p className="text-[13px] text-muted">{t("{n}/{max}장, 여러 장이면 함께 읽어요(예: 완성 사진 + 재료 사진, 책 두 쪽).", { n: photos.length, max: PHOTO_MAX })}</p>
                  <fieldset>
                    <legend className="mb-1 text-[15px] font-bold">{t("어떤 사진인가요")}</legend>
                    <div className="flex flex-wrap gap-2">
                      {(Object.keys(modeLabel) as ExtractPhotoMode[]).map((m) => <Chip key={m} selected={mode === m} onClick={() => setMode(m)}>{modeLabel[m]}</Chip>)}
                    </div>
                  </fieldset>
                  {!(noAi && mode === "WRITTEN") && <HintInput value={hint} onChange={setHint} required={noAi} />}
                  <ul className="list-disc space-y-0.5 pl-5 text-[13px] text-muted">
                    <li>{t("완성 요리: 밝은 곳에서, 그릇 전체가 나오게 위에서 비스듬히 찍으면 재료와 썬 모양까지 잘 읽어요.")}</li>
                    <li>{t("손글씨·책: 글자가 화면을 꽉 채우게, 그림자 없이 똑바로 찍어 주세요.")}</li>
                  </ul>
                  {!noAi && <p className="text-[13px] text-muted">{t("AI가 사진 종류를 먼저 알아본 뒤, 적힌 글은 그대로 옮기고 요리 사진은 보이는 재료로 레시피를 짜요.")}{left(u)}</p>}
                </>
              )}
              {tab === "VIDEO" && (
                <>
                  <div className="flex flex-wrap gap-2">
                    <CameraPick accept="video/*" capture icon="🎥" label={t("영상 찍기")} onPick={(fs) => pickVideo(fs[0])} />
                    <FilePick accept="video/mp4,video/quicktime,video/webm,video/*" icon="🎞️" label={video ? t("다른 영상 고르기") : t("영상 고르기")} onPick={(fs) => pickVideo(fs[0])} />
                  </div>
                  {video && (
                    <p className="rounded-[18px] bg-stone px-4 py-[15px] text-[14px] leading-[21px]">
                      <b className="break-all">{video.file.name}</b><br />
                      <span className="text-muted">{(video.file.size / 1024 / 1024).toFixed(1)}MB{video.seconds !== null ? `, ${clock(video.seconds)}` : ""}</span>
                    </p>
                  )}
                  <HintInput value={hint} onChange={setHint} required={noAi && !anySpeech} />
                  {!noAi && <p className="text-[13px] text-muted">
                    {t("15분, 300MB까지. 장면이 바뀌는 곳을 골라 보고, 영상 속 말을 받아 적어 분량과 순서를 맞춰요. 단계마다 영상의 몇 분 몇 초인지 표시해요. 다 읽은 영상은 바로 지워요.")}{left(uv)}
                  </p>}
                </>
              )}
              {tab === "URL" && (
                <>
                  <label className="block"><span className="mb-[7px] block text-[14px] font-semibold">{t("레시피, 영상 주소")}</span>
                    <input className={inputCls} type="url" inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} onPaste={(e) => { const v = e.clipboardData.getData("text"); if (/https?:\/\//.test(v)) { e.preventDefault(); setUrl(linkIn(v)); } }} placeholder="https://" /></label>
                  {videoLink && <HintInput value={hint} onChange={setHint} />}
                  <p className="text-[13px] text-muted">
                    {videoLink
                      ? t("영상 링크예요. 영상은 내려받지 않고 제목·설명란·대표 장면만 읽어요. 설명란에 레시피 페이지 링크가 있으면 그 재료와 분량도 함께 읽어요.") + (noAi ? "" : left(u))
                      : t("웹페이지에 담긴 재료·분량·순서 정보만 읽어요. 사진은 가져오지 않고 원문 링크를 남겨요. 영상 공유 링크도 넣을 수 있어요.")}
                  </p>
                </>
              )}
              {ocrNote && <p className="rounded-[18px] bg-stone px-4 py-[15px] text-[14px] leading-[21px]" role="status">{ocrNote}</p>}
              {tab === "TEXT" && (
                <label className="block"><span className="mb-[7px] block text-[14px] font-semibold">{t("레시피 글")}</span>
                  <textarea rows={10} value={text} onChange={(e) => setText(e.target.value)} placeholder={t("재료\n두부 1모\n된장 2큰술\n\n만드는 법\n1. 물을 끓여요")}
                    className="w-full rounded-[16px] border border-line bg-white p-4 text-[16px] outline-none focus:border-sage" /></label>
              )}
              <ActionError error={imp.error}
                limitText={tab === "VIDEO" ? t("영상 가져오기를 이번 달에 쓸 수 있는 만큼 다 썼어요.") : t("사진·링크 가져오기를 이번 달에 쓸 수 있는 만큼 다 썼어요.")}
                planReason={t("사진·영상으로 가져오기는 구독하면 더 많이 쓸 수 있어요.")} />
              <PrimaryButton onClick={run} disabled={imp.busy || !canRun}>{imp.busy ? t("읽는 중…") : t("가져오기")}</PrimaryButton>
              <SecondaryButton onClick={() => setPhase({ kind: "edit", draft: emptyDraft() })} className="w-full">{t("직접 쓰기")}</SecondaryButton>
            </div>
            <Note>{t("가져온 레시피는 나만 볼 수 있어요. 공개하거나 판매할 수 없어요.")}</Note>
          </div>
        )}
    </Screen>
  );
}

function HintInput({ value, onChange, required }: { value: string; onChange: (v: string) => void; required?: boolean }) {
  return (
    <label className="block"><span className="mb-[7px] block text-[14px] font-semibold">{required ? t("요리 이름") : t("요리 이름(선택)")}</span>
      <input className={inputCls} value={value} maxLength={60} onChange={(e) => onChange(e.target.value)} placeholder={t("알면 적어 주세요. 더 정확해져요, 예: 김치찌개")} /></label>
  );
}

/** 휴대폰에서 바로 카메라를 여는 고르기(capture). 컴퓨터에서는 파일 고르기와 같다 */
function CameraPick({ accept, label, icon, onPick, disabled, capture }: { accept: string; label: string; icon?: string; onPick: (files: File[]) => void; disabled?: boolean; capture?: boolean }) {
  return (
    <label className={`inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-[15px] bg-sage px-5 text-[15px] font-bold text-on-sage ${disabled ? "pointer-events-none opacity-50" : ""}`}>
      {icon && <Glyph e={icon} size={18} />}{label}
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
    <section className="card mt-6 p-[18px]" aria-live="polite" aria-busy="true">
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

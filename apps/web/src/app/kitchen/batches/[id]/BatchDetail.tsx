"use client";

import { useEffect, useState } from "react";
import type { AiFermentHelpResult, FermentBatch } from "@sotdam/shared";
import { batchTempWarning, batchTrendText, starterFeed, t } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/hooks";
import { dateText, dateTimeText } from "@/lib/format";
import { uploadFile } from "@/lib/upload";
import { batchKindLabel, GRAVITY_KINDS } from "@/lib/labels";
import { Field, PrimaryButton, Screen, SecondaryButton, SectionTitle, inputCls } from "@/components/ui";
import { SplitView } from "@/components/SplitView";
import { Checklist } from "@/components/Checklist";
import { ConfirmCard, ResultCard } from "@/components/Cards";
import { ErrorState, LoginPrompt, Skeleton } from "@/components/states";
import { ActionError, EstimateTag, FilePick, SafetyNotice, StarInput, useAction, useToast } from "@/components/v3ui";
import { BatchChart } from "./BatchChart";
import { DeviceCard, ShareCard, StyleCard } from "./BatchV4";
import { TopBar } from "@/components/TopBar";
import { Glyph } from "@/components/Icons";

export function BatchDetail({ id }: { id: number }) {
  const { user, ready } = useAuth();
  const q = useAsync(() => api.batches.get(id), [id, user?.id], ready && !!user && Number.isFinite(id));
  const [b, setB] = useState<FermentBatch | null>(null);
  const toast = useToast();
  useEffect(() => { if (q.data) setB(q.data); }, [q.data]);

  return (
    <Screen>
      <TopBar title={t("발효 기록")} backHref="/kitchen#batches" />
      {!ready ? <Skeleton className="mt-4 h-64" /> : !user ? <div className="mt-4"><LoginPrompt what={t("발효 기록을 볼 수 있어요")} next={`/kitchen/batches/${id}`} /></div>
        : q.loading && !b ? <Skeleton className="mt-4 h-96" /> : q.error && !b ? <div className="mt-4"><ErrorState error={q.error} onRetry={q.reload} /></div>
        : b ? (
          <div className="mt-2">
            <SplitView paneLabel={t("일정과 도우미")} pane={<Pane b={b} onChange={setB} onToast={toast.show} />}>
              <Main b={b} onChange={setB} onToast={toast.show} />
            </SplitView>
          </div>
        ) : null}
      {toast.node}
    </Screen>
  );
}

function Main({ b, onChange, onToast }: { b: FermentBatch; onChange: (b: FermentBatch) => void; onToast: (t: string) => void }) {
  const s = b.stats;
  const gravityKind = GRAVITY_KINDS.includes(b.kind);
  return (
    <article>
      <p className="text-[14px] font-semibold text-muted">{batchKindLabel[b.kind] ?? t("발효")}, {t("{date} 시작", { date: dateText(b.startedAt) })}{b.status === "DONE" ? `, ${t("다 만들었어요")}` : ""}</p>
      <h1 className="text-[25px] font-semibold leading-[35px] tracking-[-0.9px]">{b.name} <span className="text-[18px] text-muted">{t("{n}일째", { n: b.day })}</span></h1>

      {/* 통계 카드 */}
      <section aria-label={t("발효 상태")} className="mt-5 card p-[18px]">
        <p className="text-[16px] font-bold">{(s?.trendText && batchTrendText(s)) || t("기록이 쌓이면 발효 흐름을 알려 줘요.")}</p>
        <dl className="mt-3 grid grid-cols-2 gap-3">
          {s?.abvEstimate !== undefined && <Stat k={<>{t("도수")} <EstimateTag /></>} v={`${s.abvEstimate}%`} />}
          {s?.attenuationPct !== undefined && <Stat k={<>{t("발효도")} <EstimateTag /></>} v={`${Math.round(s.attenuationPct)}%`} />}
          {b.og !== undefined && <Stat k={t("처음 비중")} v={b.og.toFixed(3)} />}
          {s?.lastTempC !== undefined && <Stat k={t("최근 온도")} v={`${s.lastTempC}℃`} />}
        </dl>
        {s?.sugarBreakReached && <p className="mt-3 rounded-[14px] bg-stone px-4 py-2 text-[14px]">{t("당 1/3 분해 지점을 지났어요 — 영양제를 나눠 넣는다면 지금이 마지막이에요.")}</p>}
        {s?.tempWarning && <p className="mt-3 rounded-[14px] bg-stone px-4 py-2 text-[14px] font-semibold"><Glyph e="🌡️" size={17} className="mr-1.5" />{batchTempWarning(s, b.kind)}</p>}
      </section>

      <StyleCard b={b} onChange={onChange} />

      <SectionTitle>{t("그래프")}</SectionTitle>
      <BatchChart logs={b.logs} preferGravity={gravityKind} />

      <SectionTitle>{t("기록 {n}개", { n: b.logs.length })}</SectionTitle>
      {b.status === "ACTIVE" && <LogForm b={b} onChange={onChange} onToast={onToast} />}
      {!b.logs.length ? <p className="mt-3 text-muted">{t("아직 적은 기록이 없어요.")}</p> : (
        <ul className="mt-4 space-y-2">
          {b.logs.slice().reverse().map((l, i) => (
            <li key={i} className="flex gap-3 rounded-[18px] border border-line p-4">
              {l.photoUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={l.photoUrl} alt={t("기록 사진")} loading="lazy" className="h-20 w-20 shrink-0 rounded-[10px] object-cover" />
              )}
              <div className="text-[15px]">
                <p className="text-[13px] text-muted">{dateTimeText(l.at)}{l.kind === "FEED" ? `, ${t("먹이")}` : ""}</p>
                <p>{[l.tempC !== undefined && `${l.tempC}℃`, l.gravity !== undefined && t("비중 {v}", { v: l.gravity }), l.ph !== undefined && `pH ${l.ph}`].filter(Boolean).join(", ")}</p>
                {l.note && <p>{l.note}</p>}
              </div>
            </li>
          ))}
        </ul>
      )}
      {b.status === "DONE" && (b.rating || b.finishNote) && (
        <ResultCard className="mt-6" emoji="🏁" title={t("다 만들었어요")} summary={b.rating ? t("별점 {stars}", { stars: "★".repeat(b.rating) }) : undefined}>{b.finishNote && <p>{b.finishNote}</p>}</ResultCard>
      )}
    </article>
  );
}

function Stat({ k, v }: { k: React.ReactNode; v: string }) {
  return <div><dt className="flex items-center gap-1 text-[13px] text-muted">{k}</dt><dd className="text-[20px] font-extrabold">{v}</dd></div>;
}

function LogForm({ b, onChange, onToast }: { b: FermentBatch; onChange: (b: FermentBatch) => void; onToast: (t: string) => void }) {
  const [open, setOpen] = useState(false);
  const [tempC, setTemp] = useState("");
  const [gravity, setGravity] = useState("");
  const [ph, setPh] = useState("");
  const [note, setNote] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const act = useAction();
  const n = (v: string) => (v.trim() === "" ? undefined : Number(v));
  if (!open) return <SecondaryButton onClick={() => setOpen(true)}>{t("오늘 상태 적기")}</SecondaryButton>;
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const res = await act.run(async () => {
      const photoUploadId = file ? (await uploadFile(file, "BATCH_PHOTO")).id : undefined;
      return api.batches.logV3(b.id, { tempC: n(tempC), gravity: n(gravity), ph: n(ph), note: note.trim() || undefined, photoUploadId });
    });
    if (res) { onChange(res); setTemp(""); setGravity(""); setPh(""); setNote(""); setFile(null); setOpen(false); onToast(t("기록했어요")); }
  }
  const f = `${inputCls} h-12`;
  return (
    <form onSubmit={submit} className="anim-fade space-y-3 card p-[18px]">
      <div className="grid grid-cols-3 gap-2">
        <Field label={t("온도(℃)")}><input className={f} inputMode="decimal" value={tempC} onChange={(e) => setTemp(e.target.value)} /></Field>
        <Field label={t("비중")}><input className={f} inputMode="decimal" placeholder="1.020" value={gravity} onChange={(e) => setGravity(e.target.value)} /></Field>
        <Field label="pH"><input className={f} inputMode="decimal" placeholder="4.2" value={ph} onChange={(e) => setPh(e.target.value)} /></Field>
      </div>
      <Field label={t("메모")}><input className={f} maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("예: 기포가 줄었어요")} /></Field>
      <div className="flex flex-wrap items-center gap-3">
        <FilePick accept="image/jpeg,image/png,image/webp,image/heic" label={file ? t("사진 바꾸기") : t("사진")} onPick={(fs) => setFile(fs[0])} />
        {file && <span className="text-[14px] text-muted">{file.name}</span>}
      </div>
      <ActionError error={act.error} />
      <div className="flex gap-2">
        <SecondaryButton type="submit" disabled={act.busy} className="flex-1">{act.busy ? t("적는 중…") : t("기록하기")}</SecondaryButton>
        <SecondaryButton onClick={() => setOpen(false)} className="bg-transparent">{t("취소")}</SecondaryButton>
      </div>
    </form>
  );
}

function Pane({ b, onChange, onToast }: { b: FermentBatch; onChange: (b: FermentBatch) => void; onToast: (t: string) => void }) {
  const act = useAction();
  const [finishOpen, setFinishOpen] = useState(false);
  const [rating, setRating] = useState(0);
  const [note, setNote] = useState("");
  const cur = b.timeline.findIndex((tl) => !tl.done);
  const starter = b.kind === "SOURDOUGH_STARTER";
  const feedPlan = starterFeed(50, [1, 1, 1]);

  async function stepDone(i: number) {
    if (b.timeline[i].done || b.status !== "ACTIVE") return;
    const res = await act.run(() => api.batches.stepDone(b.id, i));
    if (res) { onChange(res); onToast(t("한 단계 끝냈어요")); }
  }
  async function feed() {
    const res = await act.run(() => api.batches.feed(b.id, { flourG: feedPlan.flourG, waterG: feedPlan.waterG }));
    if (res) { onChange(res); onToast(t("먹이 준 걸 기록했어요")); }
  }

  return (
    <div className="space-y-5">
      {starter && b.status === "ACTIVE" && (
        <section className="card p-[18px]">
          <h2 className="font-extrabold">{t("스타터 먹이")}</h2>
          <p className="mt-1 text-[15px]">{b.nextFeedAt ? t("다음 먹이, {date}", { date: dateTimeText(b.nextFeedAt) }) : t("먹이 시간을 아직 몰라요.")}{b.feedEveryHours ? ` (${t("{n}시간마다", { n: b.feedEveryHours })})` : ""}</p>
          <p className="mt-1 text-[13px] text-muted">{t("1:1:1이면 스타터 {s}g에 가루 {f}g, 물 {w}g", { s: feedPlan.starterG, f: feedPlan.flourG, w: feedPlan.waterG })}</p>
          <div className="mt-3"><PrimaryButton onClick={feed} disabled={act.busy}>{t("먹이 줬어요")}</PrimaryButton></div>
        </section>
      )}
      {b.timeline.length > 0 && (
        <section className="card p-[18px]">
          <h2 className="mb-3 font-extrabold">{t("일정")}</h2>
          <Checklist onPick={b.status === "ACTIVE" ? stepDone : undefined}
            items={b.timeline.map((tl, i) => ({ key: i, label: tl.text, sub: `${dateText(tl.at)}${!tl.done && i === cur && b.status === "ACTIVE" ? `, ${t("눌러서 끝내기")}` : ""}`, state: tl.done ? "done" : i === cur ? "current" : "todo" }))} />
        </section>
      )}
      {b.status === "ACTIVE" && <FermentHelp batchId={b.id} />}
      {(b.status === "ACTIVE" || b.deviceConnected) && <DeviceCard b={b} onChange={onChange} />}
      <ShareCard b={b} />
      <ActionError error={act.error} />
      {b.status === "ACTIVE" && (
        <section className="card p-[18px]">
          <h2 className="font-extrabold">{t("다 만들었나요?")}</h2>
          <div className="mt-2"><StarInput value={rating} onChange={setRating} label={t("이번 병 별점")} /></div>
          <label className="mt-2 block"><span className="sr-only">{t("마무리 메모")}</span>
            <input className={`${inputCls} h-12`} value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder={t("맛, 다음에 바꿀 점")} /></label>
          <SecondaryButton onClick={() => setFinishOpen(true)} className="mt-3 w-full">{t("다 됐어요")}</SecondaryButton>
        </section>
      )}
      <ConfirmCard open={finishOpen} title={t("이 병을 끝낼까요?")} confirmLabel={t("끝내기")} accent={false} busy={act.busy}
        points={[t("기록을 ‘다 만든 병’으로 옮겨요."), t("더는 일정·먹이 알림이 오지 않아요."), rating ? t("별점 {n}점을 남겨요.", { n: rating }) : t("별점은 남기지 않아요.")]}
        onCancel={() => setFinishOpen(false)}
        onConfirm={async () => { const res = await act.run(() => api.batches.finishV3(b.id, { rating: rating || undefined, note: note.trim() || undefined })); setFinishOpen(false); if (res) { onChange(res); onToast(t("수고했어요! 다 만든 병으로 옮겼어요")); } }} />
    </div>
  );
}

function FermentHelp({ batchId }: { batchId: number }) {
  const [symptom, setSymptom] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [res, setRes] = useState<AiFermentHelpResult | null>(null);
  const act = useAction();
  async function ask(e: React.FormEvent) {
    e.preventDefault();
    setRes(null);
    const r = await act.run(async () => {
      const photoUploadId = file ? (await uploadFile(file, "BATCH_PHOTO")).id : undefined;
      return api.ai.fermentHelp({ batchId, symptom: symptom.trim(), photoUploadId });
    });
    if (r) setRes(r);
  }
  return (
    <section className="card p-[18px]">
      <h2 className="font-extrabold">{t("발효 상태 물어보기")}</h2>
      <form onSubmit={ask} className="mt-3 space-y-3">
        <label className="block"><span className="sr-only">{t("어떤 상태인가요?")}</span>
          <textarea rows={3} required value={symptom} maxLength={500} onChange={(e) => setSymptom(e.target.value)} placeholder={t("예: 위에 하얀 막이 생겼어요, 시큼한 냄새가 나요")}
            className="w-full rounded-[16px] border border-line bg-white p-3 text-[16px] outline-none focus:border-sage" /></label>
        <div className="flex flex-wrap items-center gap-2">
          <FilePick accept="image/jpeg,image/png,image/webp,image/heic" label={file ? t("사진 바꾸기") : t("사진(선택)")} onPick={(fs) => setFile(fs[0])} />
          {file && <span className="text-[13px] text-muted">{file.name}</span>}
        </div>
        <ActionError error={act.error} limitText={t("오늘 발효 도우미를 쓸 수 있는 횟수를 다 썼어요.")} />
        <SecondaryButton type="submit" disabled={act.busy || !symptom.trim()} className="w-full">{act.busy ? t("살펴보는 중…") : t("물어보기")}</SecondaryButton>
      </form>
      {res && <HelpResult r={res} />}
    </section>
  );
}

function HelpResult({ r }: { r: AiFermentHelpResult }) {
  const body = (
    <>
      <p className="text-[15px]">{r.answer}</p>
      {r.checks.length > 0 && <ul className="mt-2 list-disc space-y-1 pl-5 text-[14px]">{r.checks.map((c, i) => <li key={i}>{c}</li>)}</ul>}
      <p className="mt-2 text-[13px] text-muted">{r.disclaimer}, {r.engine === "AI" ? t("AI 답변") : t("규칙 답변")}, {t("오늘 {n}번 더", { n: Math.max(0, r.remaining) })}</p>
    </>
  );
  if (r.severity === "DISCARD") return <SafetyNotice className="mt-4" title={t("버리세요 — 먹지 마세요")}>{body}</SafetyNotice>;
  return (
    <div className="anim-fade mt-4 card p-[18px]">
      <p className={`mb-1 font-extrabold ${r.severity === "OK" ? "text-[#80590a]" : ""}`}>{r.severity === "OK" ? t("정상으로 보여요") : t("지켜봐요")}</p>
      {body}
    </div>
  );
}

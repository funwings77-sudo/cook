"use client";
import { useState } from "react";
import type { Employment, HiringStatus, Job, JobInput, JobRole } from "@sotdam/shared";
import { api, errorCode, errorMessage, fieldErrors } from "@/lib/api";
import { startCheckout } from "@/lib/checkout";
import { dateLabel, employmentLabel, jobRoleLabel, won } from "@/lib/format";
import { Button, Card, ConfirmDialog, Field, Modal, Notice, ResultCard } from "./ui";

export const JOB_POST_KRW = 29_000;
export const HIRING_PLAN_KRW = 99_000;

const ROLES = Object.keys(jobRoleLabel) as JobRole[];
const EMPLOYMENTS = Object.keys(employmentLabel) as Employment[];
const lines = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);

/** 채용 이용권 상태 띠 */
export function HiringBanner({ h }: { h?: HiringStatus }) {
  if (!h) return null;
  const active = !!h.planActiveUntil && new Date(h.planActiveUntil).getTime() > Date.now();
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-line bg-white px-4 py-3">
      <div className="text-[14px]">
        {active
          ? <><b>채용 이용권 사용 중</b> · {dateLabel(h.planActiveUntil)}까지 · 공고 무제한 + 목록 상단 노출</>
          : <><b>채용 이용권이 없어요</b> · 공고마다 {won(h.singlePostPriceKrw || JOB_POST_KRW)}(30일) 또는 이용권 월 {won(h.planMonthlyKrw || HIRING_PLAN_KRW)}</>}
        <span className="ml-2 text-muted">게시 중 공고 {h.openJobs}개</span>
      </div>
    </div>
  );
}

type Form = { title: string; role: JobRole; employment: Employment; region: string; salaryText: string; description: string; requirements: string; benefits: string };
const toForm = (j?: Job): Form => ({
  title: j?.title ?? "", role: j?.role ?? "COOK", employment: j?.employment ?? "FULL_TIME", region: j?.region ?? "", salaryText: j?.salaryText ?? "",
  description: j?.description ?? "", requirements: (j?.requirements ?? []).join("\n"), benefits: (j?.benefits ?? []).join("\n"),
});

/** 공고 작성·수정 */
export function JobForm({ job, onSaved, onCancel }: { job?: Job; onSaved: (j: Job) => void; onCancel?: () => void }) {
  const [f, setF] = useState<Form>(() => toForm(job));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [fe, setFe] = useState<Record<string, string>>({});
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((p) => ({ ...p, [k]: v }));

  async function save() {
    setError(undefined); setFe({});
    if (!f.title.trim() || !f.region.trim() || !f.salaryText.trim() || !f.description.trim()) { setError("제목·근무 지역·급여·하는 일을 모두 써 주세요."); return; }
    const body: JobInput = {
      title: f.title.trim(), role: f.role, employment: f.employment, region: f.region.trim(), salaryText: f.salaryText.trim(),
      description: f.description.trim(), requirements: lines(f.requirements), benefits: lines(f.benefits),
    };
    setBusy(true);
    try {
      const saved = job ? await api.studio.updateJob(job.id, body) : await api.studio.createJob(body);
      onSaved(saved);
    } catch (e) { setError(errorMessage(e)); setFe(fieldErrors(e)); }
    finally { setBusy(false); }
  }

  return (
    <Card title={job ? "공고 고치기" : "새 공고"} desc="저장하면 '작성 중'으로 남고, 게시해야 사람들에게 보여요.">
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="공고 제목" className="md:col-span-2" error={fe.title}><input className="input" maxLength={160} value={f.title} onChange={(e) => set("title", e.target.value)} placeholder="예: 한식 주방 조리 담당(경력 1년 이상)" /></Field>
        <Field label="직무">
          <select className="input" value={f.role} onChange={(e) => set("role", e.target.value as JobRole)}>{ROLES.map((r) => <option key={r} value={r}>{jobRoleLabel[r]}</option>)}</select>
        </Field>
        <Field label="고용 형태">
          <select className="input" value={f.employment} onChange={(e) => set("employment", e.target.value as Employment)}>{EMPLOYMENTS.map((r) => <option key={r} value={r}>{employmentLabel[r]}</option>)}</select>
        </Field>
        <Field label="근무 지역" error={fe.region}><input className="input" maxLength={80} value={f.region} onChange={(e) => set("region", e.target.value)} placeholder="예: 서울 마포구" /></Field>
        <Field label="급여" error={fe.salaryText} help="최저임금 이상으로, 협의라면 '협의'라고 써 주세요."><input className="input" maxLength={160} value={f.salaryText} onChange={(e) => set("salaryText", e.target.value)} placeholder="예: 월 280만 원" /></Field>
        <Field label="하는 일" className="md:col-span-2" error={fe.description}><textarea className="input min-h-32" maxLength={10000} value={f.description} onChange={(e) => set("description", e.target.value)} /></Field>
        <Field label="자격 요건 (한 줄에 하나)" error={fe.requirements}><textarea className="input min-h-24" value={f.requirements} onChange={(e) => set("requirements", e.target.value)} placeholder={"보건증\n칼 다루기 기본"} /></Field>
        <Field label="복리후생 (한 줄에 하나)" error={fe.benefits}><textarea className="input min-h-24" value={f.benefits} onChange={(e) => set("benefits", e.target.value)} placeholder={"식사 제공\n4대 보험"} /></Field>
      </div>
      <p className="help mt-3">성별·나이·출신 지역 같은 차별 조건은 쓸 수 없어요(신고되면 숨겨져요). 지원자가 붙이는 솥담 수료 확인서는 공인 자격이 아니에요.</p>
      {error && <div className="mt-3"><Notice tone="neutral">{error}</Notice></div>}
      <div className="mt-4 flex justify-end gap-2 border-t border-line pt-4">
        {onCancel && <Button variant="ghost" size="lg" onClick={onCancel} disabled={busy}>취소</Button>}
        <Button variant="dark" size="lg" onClick={save} busy={busy}>{job ? "저장" : "작성 중으로 저장"}</Button>
      </div>
    </Card>
  );
}

/**
 * 게시: 확인 카드 → 게시 시도. 채용 이용권이 없어 402 PAYMENT_REQUIRED가 오면
 * 공고 1건(JOB_POST) / 채용 이용권(HIRING_PLAN) 중 고르는 카드를 보여 주고 결제 페이지로 보낸다.
 */
export function PublishJob({ job, hiring, onPublished }: { job: Job; hiring?: HiringStatus; onPublished: (j: Job) => void }) {
  const [confirm, setConfirm] = useState(false);
  const [choice, setChoice] = useState(false);
  const [busy, setBusy] = useState<"publish" | "JOB_POST" | "HIRING_PLAN" | null>(null);
  const [error, setError] = useState<string>();
  const single = hiring?.singlePostPriceKrw || JOB_POST_KRW;
  const plan = hiring?.planMonthlyKrw || HIRING_PLAN_KRW;

  async function publish() {
    setBusy("publish"); setError(undefined);
    try {
      const j = await api.studio.publishJob(job.id);
      setConfirm(false);
      onPublished(j);
    } catch (e) {
      if (errorCode(e) === "PAYMENT_REQUIRED") { setConfirm(false); setChoice(true); }
      else setError(errorMessage(e));
    } finally { setBusy(null); }
  }

  async function pay(kind: "JOB_POST" | "HIRING_PLAN") {
    setBusy(kind); setError(undefined);
    try {
      const intent = await startCheckout(kind === "JOB_POST" ? { kind, jobId: job.id } : { kind });
      if (intent.status === "DONE") {
        // 개발용 즉시 승인: 공고 1건은 이미 게시됨, 이용권은 이어서 게시한다.
        const j = kind === "JOB_POST" ? (await api.studio.jobs()).find((x) => x.id === job.id) ?? job : await api.studio.publishJob(job.id);
        setChoice(false);
        onPublished(j);
      }
    } catch (e) { setError(errorMessage(e)); }
    finally { setBusy(null); }
  }

  return (
    <>
      <Button variant="primary" size="lg" onClick={() => { setError(undefined); setConfirm(true); }}>게시하기</Button>
      <ConfirmDialog open={confirm} title="공고를 게시할까요?" confirmLabel="게시" busy={busy === "publish"} error={error} onConfirm={publish} onClose={() => setConfirm(false)}
        effects={[
          "채용 공고 목록과 검색에 바로 보여요.",
          "채용 이용권이 있으면 무료로, 없으면 결제 방법을 고르는 화면이 나와요.",
          "게시 중에도 고칠 수 있고, 언제든 마감할 수 있어요.",
        ]}>
        <p><b>{job.title}</b></p>
      </ConfirmDialog>
      <Modal open={choice} onClose={() => setChoice(false)} title="게시 방법을 골라 주세요" wide>
        <div className="space-y-3">
          <p className="text-[14px] text-muted">채용 이용권이 없어서 결제가 필요해요. 결제는 웹 결제 페이지에서 해요(부가세 포함).</p>
          <div className="grid gap-3 md:grid-cols-2">
            <ResultCard title={`공고 1건 ${won(single)}`} summary="이 공고만 30일 동안 게시해요."
              actions={<Button variant="dark" size="lg" busy={busy === "JOB_POST"} disabled={busy !== null} onClick={() => pay("JOB_POST")}>공고 1건 결제</Button>}>
              <ul className="list-disc space-y-1 pl-5 text-[13px]"><li>결제가 끝나면 바로 게시돼요.</li><li>30일 뒤 자동으로 기간이 끝나요.</li></ul>
            </ResultCard>
            <ResultCard title={`채용 이용권 월 ${won(plan)}`} summary="한 달 동안 공고를 몇 개든 올려요."
              actions={<Button variant="outline" size="lg" busy={busy === "HIRING_PLAN"} disabled={busy !== null} onClick={() => pay("HIRING_PLAN")}>이용권 결제</Button>}>
              <ul className="list-disc space-y-1 pl-5 text-[13px]"><li>공고 무제한 + 목록 상단 노출</li><li>결제 후 이 화면에서 &apos;게시하기&apos;를 한 번 더 눌러 주세요.</li><li>공고 {Math.ceil(plan / single)}개 이상이면 이득이에요.</li></ul>
            </ResultCard>
          </div>
          {error && <Notice tone="neutral">{error}</Notice>}
        </div>
      </Modal>
    </>
  );
}

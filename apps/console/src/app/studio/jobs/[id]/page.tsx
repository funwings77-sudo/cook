"use client";
import { useParams } from "next/navigation";
import { useState } from "react";
import type { Job, JobApplication } from "@sotdam/shared";
import { BusinessOnly } from "@/components/business-only";
import { HiringBanner, JobForm, PublishJob } from "@/components/jobs";
import { Async, Badge, Button, Card, ConfirmDialog, Empty, LinkButton, Notice, PageHeader, SplitLayout, cx } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { applicationStatusLabel, dateLabel, dateTimeLabel, employmentLabel, jobRoleLabel, jobStatusLabel, jobStatusTone } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";

const APP_STATUSES = Object.keys(applicationStatusLabel) as JobApplication["status"][];
const FINAL: JobApplication["status"][] = ["REJECTED", "HIRED"];

export default function JobDetailPage() {
  return <BusinessOnly><JobDetail /></BusinessOnly>;
}

function JobDetail() {
  const { id } = useParams<{ id: string }>();
  const jid = Number(id);
  // 계약에 '공고 1건' 함수가 없어 내 공고 목록에서 찾는다.
  const job = useLoad(async () => {
    const j = (await api.studio.jobs()).find((x) => x.id === jid);
    if (!j) throw new Error("공고를 찾을 수 없어요. 이미 지워졌을 수 있어요.");
    return j;
  }, [jid]);
  const hiring = useLoad(() => api.studio.hiring(), []);
  const apps = useLoad(() => api.studio.applications(jid), [jid]);
  const [editing, setEditing] = useState(false);
  const [msg, setMsg] = useState<string>();
  const [closing, setClosing] = useState(false);
  const [closeBusy, setCloseBusy] = useState(false);
  const [closeError, setCloseError] = useState<string>();

  function updated(j: Job, text?: string) {
    job.setData(j);
    if (text) setMsg(text);
    hiring.reload();
  }

  async function close() {
    setCloseBusy(true); setCloseError(undefined);
    try {
      updated(await api.studio.closeJob(jid), "공고를 마감했어요.");
      setClosing(false);
    } catch (e) { setCloseError(errorMessage(e)); }
    finally { setCloseBusy(false); }
  }

  const j = job.data;
  return (
    <>
      <PageHeader title={j?.title ?? "공고"} actions={<LinkButton href="/studio/jobs">목록</LinkButton>}
        desc={j ? <>{jobRoleLabel[j.role] ?? j.role} · {employmentLabel[j.employment] ?? j.employment} · {j.region} · {j.salaryText}</> : undefined} />
      <HiringBanner h={hiring.data} />
      {msg && <div className="mb-3"><Notice tone="ok">{msg}</Notice></div>}
      <Async state={job} rows={5}>
        {(j) => (
          <SplitLayout asideLabel="지원자" aside={<Applications state={apps} />}>
            <Card title="공고 상태" actions={<Badge tone={jobStatusTone[j.status]}>{jobStatusLabel[j.status]}</Badge>}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-[14px] text-muted">
                  {j.status === "OPEN" ? <>{dateLabel(j.closesAt)}까지 게시돼요{j.featured ? " · 상단 노출 중" : ""}.</>
                    : j.status === "DRAFT" ? "아직 사람들에게 보이지 않아요."
                    : j.status === "EXPIRED" ? "게시 기간이 끝났어요. 다시 게시하면 새로 30일이 시작돼요."
                    : "마감한 공고예요. 다시 게시할 수 있어요."}
                </p>
                <div className="flex flex-wrap gap-2">
                  {!editing && <Button variant="outline" size="lg" onClick={() => setEditing(true)}>고치기</Button>}
                  {j.status === "OPEN"
                    ? <Button variant="danger" size="lg" onClick={() => { setCloseError(undefined); setClosing(true); }}>마감하기</Button>
                    : <PublishJob job={j} hiring={hiring.data} onPublished={(x) => updated(x, "공고를 게시했어요.")} />}
                </div>
              </div>
            </Card>
            {editing ? (
              <JobForm job={j} onSaved={(x) => { updated(x, "저장했어요."); setEditing(false); }} onCancel={() => setEditing(false)} />
            ) : (
              <Card title="공고 내용">
                <p className="whitespace-pre-wrap text-[14px] leading-relaxed">{j.description}</p>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div><p className="text-[12px] font-semibold text-muted">자격 요건</p><ul className="mt-1 list-disc pl-5 text-[14px]">{j.requirements.length ? j.requirements.map((r) => <li key={r}>{r}</li>) : <li className="list-none text-muted">없음</li>}</ul></div>
                  <div><p className="text-[12px] font-semibold text-muted">복리후생</p><ul className="mt-1 list-disc pl-5 text-[14px]">{j.benefits.length ? j.benefits.map((r) => <li key={r}>{r}</li>) : <li className="list-none text-muted">없음</li>}</ul></div>
                </div>
              </Card>
            )}
          </SplitLayout>
        )}
      </Async>
      <ConfirmDialog open={closing} title="공고를 마감할까요?" danger confirmLabel="마감" busy={closeBusy} error={closeError} onConfirm={close} onClose={() => setClosing(false)}
        effects={["목록·검색에서 바로 빠지고 새 지원을 받지 않아요.", "이미 받은 지원서는 그대로 볼 수 있어요.", "공고 1건 결제의 남은 기간은 돌려받지 않아요."]}>
        <p><b>{j?.title}</b></p>
      </ConfirmDialog>
    </>
  );
}

function Applications({ state }: { state: ReturnType<typeof useLoad<JobApplication[]>> }) {
  const [pending, setPending] = useState<{ a: JobApplication; status: JobApplication["status"] }>();
  const [busyId, setBusyId] = useState<number>();
  const [error, setError] = useState<string>();

  async function setStatus(a: JobApplication, status: JobApplication["status"]) {
    setBusyId(a.id); setError(undefined);
    try {
      const r = await api.studio.setApplicationStatus(a.id, status);
      state.setData((prev) => (prev ?? []).map((x) => (x.id === a.id ? { ...x, ...r } : x)));
      setPending(undefined);
    } catch (e) { setError(errorMessage(e)); }
    finally { setBusyId(undefined); }
  }

  return (
    <Card pad={false} title={state.data ? `지원자 ${state.data.length}명` : "지원자"} desc="상태를 바꾸면 지원자에게 알림이 가요.">
      <div className="p-3">
        {error && !pending && <div className="mb-2"><Notice tone="neutral">{error}</Notice></div>}
        <Async state={state} rows={3} empty={(d) => (d.length === 0 ? <Empty title="아직 지원자가 없어요" desc="공고를 게시하면 지원서가 여기에 모여요." /> : null)}>
          {(d) => (
            <ul className="space-y-2">
              {d.map((a) => (
                <li key={a.id} className="rounded-[14px] border border-line p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-[14px] font-bold">{a.applicant.displayName}</p>
                      <p className="text-[12px] text-muted">{dateTimeLabel(a.createdAt)}</p>
                    </div>
                    <Badge tone={a.status === "HIRED" ? "olive" : a.status === "SUBMITTED" ? "saffron" : "neutral"}>{applicationStatusLabel[a.status]}</Badge>
                  </div>
                  <p className="mt-2 whitespace-pre-wrap text-[13px] leading-relaxed">{a.message}</p>
                  {a.portfolioUrl && <a href={a.portfolioUrl} target="_blank" rel="noreferrer noopener" className="mt-1 inline-block text-[13px] font-semibold text-olive underline-offset-2 hover:underline">포트폴리오 ↗</a>}
                  {a.certificates.length > 0 && (
                    <div className="mt-2">
                      <p className="text-[12px] font-semibold text-muted">솥담 수료 확인서(공인 자격 아님)</p>
                      <ul className="mt-1 space-y-0.5 text-[12px]">
                        {a.certificates.map((c) => (
                          <li key={c.code}><a href={c.verifyUrl} target="_blank" rel="noreferrer" className="underline-offset-2 hover:underline">{c.classTitle} · {c.code} ↗</a></li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <div className="mt-3 flex flex-wrap gap-1" role="group" aria-label={`${a.applicant.displayName} 상태 바꾸기`}>
                    {APP_STATUSES.filter((s) => s !== "SUBMITTED").map((s) => (
                      <button key={s} type="button" disabled={busyId !== undefined || a.status === s} aria-pressed={a.status === s}
                        onClick={() => (FINAL.includes(s) ? (setError(undefined), setPending({ a, status: s })) : setStatus(a, s))}
                        className={cx("min-h-12 rounded-full border px-3 text-[13px] font-semibold disabled:cursor-default", a.status === s ? "border-ink bg-ink text-white" : "border-line bg-white hover:bg-stone disabled:opacity-50")}>
                        {applicationStatusLabel[s]}
                      </button>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Async>
      </div>
      <ConfirmDialog open={!!pending} title={pending?.status === "HIRED" ? "합격으로 알릴까요?" : "불합격으로 알릴까요?"} confirmLabel={pending ? applicationStatusLabel[pending.status] : "확인"}
        busy={busyId !== undefined} error={error} onConfirm={() => pending && setStatus(pending.a, pending.status)} onClose={() => setPending(undefined)}
        effects={[`${pending?.a.applicant.displayName ?? "지원자"}님에게 '${pending ? applicationStatusLabel[pending.status] : ""}' 알림이 바로 가요.`, "나중에 상태를 다시 바꿀 수 있지만 보낸 알림은 되돌릴 수 없어요."]} />
    </Card>
  );
}

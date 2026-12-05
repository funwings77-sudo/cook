"use client";
import { useEffect, useState } from "react";
import type { Submission } from "@sotdam/shared";
import { Async, Badge, Button, Card, ConfirmDialog, Empty, Field, Notice, PageHeader, SplitLayout, cx } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { dateTimeLabel } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";

type Filter = "PENDING" | "ALL";
const STATUS: Record<Submission["status"], { label: string; tone: "saffron" | "olive" | "neutral" }> = {
  PENDING: { label: "채점 전", tone: "saffron" },
  PASSED: { label: "통과", tone: "olive" },
  RETRY: { label: "다시 하기", tone: "neutral" },
};

export default function SubmissionsPage() {
  const [filter, setFilter] = useState<Filter>("PENDING");
  const list = useLoad(() => api.studio.submissions(filter), [filter]);
  const [selId, setSelId] = useState<number>();
  const sel = list.data?.find((s) => s.id === selId);

  useEffect(() => {
    if (list.data && !list.data.some((s) => s.id === selId)) setSelId(list.data[0]?.id);
  }, [list.data, selId]);

  function onGraded(s: Submission) {
    list.setData((prev) => {
      const arr = prev ?? [];
      // '채점 전' 목록에서는 채점한 과제를 빼고 다음 과제로 넘어간다.
      if (filter === "PENDING") return arr.filter((x) => x.id !== s.id);
      return arr.map((x) => (x.id === s.id ? s : x));
    });
  }

  return (
    <>
      <PageHeader title="과제 채점" desc="수강생이 사진으로 낸 과제를 보고 점수와 피드백을 남겨요. 통과한 과제는 수료 확인서 조건에 들어가요." />
      <div className="mb-4 flex gap-1.5" role="tablist" aria-label="과제 보기">
        {([["PENDING", "채점 전"], ["ALL", "전체"]] as const).map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={filter === k} onClick={() => setFilter(k)}
            className={cx("min-h-12 rounded-full border px-5 text-[14px] font-semibold", filter === k ? "border-ink bg-ink text-white" : "border-line bg-white")}>
            {label}
          </button>
        ))}
      </div>
      <SplitLayout
        asideLabel="과제 목록"
        aside={
          <Card pad={false} title={list.data ? `${list.data.length}건` : "과제"}>
            <div className="p-3">
              <Async state={list} rows={4} empty={(d) => (d.length === 0 ? <Empty title={filter === "PENDING" ? "채점할 과제가 없어요" : "아직 낸 과제가 없어요"} desc="강의에 과제를 달면 수강생이 사진으로 낼 수 있어요." /> : null)}>
                {(d) => (
                  <ul className="space-y-1.5">
                    {d.map((s) => (
                      <li key={s.id}>
                        <button type="button" onClick={() => setSelId(s.id)} aria-current={s.id === selId || undefined}
                          className={cx("flex min-h-12 w-full items-center gap-3 rounded-[14px] border p-2 text-left transition-colors", s.id === selId ? "border-ink" : "border-line hover:bg-stone")}>
                          {s.photoUrl ? <img src={s.photoUrl} alt="" className="size-12 shrink-0 rounded-[10px] bg-stone object-cover" /> : <span className="size-12 shrink-0 rounded-[10px] bg-stone" />}
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[14px] font-semibold">{s.student.displayName} · {s.lessonTitle}</span>
                            <span className="block truncate text-[12px] text-muted">{s.classTitle} · {dateTimeLabel(s.createdAt)}</span>
                          </span>
                          <Badge tone={STATUS[s.status].tone}>{STATUS[s.status].label}{s.score != null ? ` ${s.score}` : ""}</Badge>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </Async>
            </div>
          </Card>
        }
      >
        {sel ? <Grader key={sel.id} s={sel} onGraded={onGraded} /> : (
          <div className="rounded-[18px] border border-dashed border-line px-6 py-14 text-center">
            <p className="font-serif text-[20px] font-bold">채점할 과제를 골라 주세요</p>
            <p className="mt-1 text-[14px] text-muted">오른쪽 목록에서 과제를 누르면 사진과 메모가 여기에 나와요.</p>
          </div>
        )}
      </SplitLayout>
    </>
  );
}

function Grader({ s, onGraded }: { s: Submission; onGraded: (s: Submission) => void }) {
  const [score, setScore] = useState(s.score != null ? String(s.score) : "80");
  const [passed, setPassed] = useState<boolean | undefined>(s.status === "PENDING" ? undefined : s.status === "PASSED");
  const [feedback, setFeedback] = useState(s.feedback ?? "");
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [done, setDone] = useState<string>();

  const n = Number(score);
  const scoreOk = score.trim() !== "" && Number.isInteger(n) && n >= 0 && n <= 100;
  const problems = [
    !scoreOk && "점수는 0~100 사이 정수로 써 주세요.",
    passed === undefined && "통과인지 다시 하기인지 골라 주세요.",
    !feedback.trim() && "피드백을 한 줄 이상 써 주세요.",
  ].filter(Boolean) as string[];

  async function grade() {
    setBusy(true); setError(undefined);
    try {
      const r = await api.studio.grade(s.id, { score: n, passed: !!passed, feedback: feedback.trim() });
      setConfirm(false);
      setDone(passed ? "통과로 채점했어요." : "다시 하기로 돌려보냈어요.");
      onGraded(r);
    } catch (e) { setError(errorMessage(e)); }
    finally { setBusy(false); }
  }

  return (
    <Card title={`${s.classTitle} · ${s.lessonTitle}`} desc={`${s.student.displayName} · ${dateTimeLabel(s.createdAt)} 제출`} className="slide-up">
      <div className="space-y-4">
        <div className="rounded-[14px] border border-line p-3">
          <p className="text-[12px] font-semibold text-muted">과제</p>
          <p className="mt-0.5 whitespace-pre-wrap text-[14px]">{s.assignment}</p>
        </div>
        {s.photoUrl ? (
          <a href={s.photoUrl} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-[14px] border border-line bg-stone">
            <img src={s.photoUrl} alt={`${s.student.displayName}의 과제 사진`} className="max-h-[480px] w-full object-contain" />
          </a>
        ) : <Notice>사진을 불러올 수 없어요.</Notice>}
        {s.note && (
          <div>
            <p className="text-[12px] font-semibold text-muted">수강생 메모</p>
            <p className="mt-0.5 whitespace-pre-wrap text-[14px]">{s.note}</p>
          </div>
        )}
        {s.status !== "PENDING" && (
          <Notice tone="info" title={`이미 채점했어요 · ${STATUS[s.status].label} ${s.score ?? ""}점`}>
            {s.gradedAt ? `${dateTimeLabel(s.gradedAt)} · ` : ""}다시 채점하면 수강생에게 새 결과가 알림으로 가요.
          </Notice>
        )}

        <div className="grid gap-4 border-t border-line pt-4 sm:grid-cols-[160px_1fr]">
          <Field label="점수 (0~100)">
            <input className="input" type="number" inputMode="numeric" min={0} max={100} value={score} onChange={(e) => setScore(e.target.value)} />
          </Field>
          <div>
            <span className="label">결과</span>
            <div className="flex gap-1.5" role="radiogroup" aria-label="채점 결과">
              {([[true, "통과"], [false, "다시 하기"]] as const).map(([v, label]) => (
                <button key={label} type="button" role="radio" aria-checked={passed === v} onClick={() => setPassed(v)}
                  className={cx("min-h-12 flex-1 rounded-full border px-4 text-[14px] font-semibold", passed === v ? "border-ink bg-ink text-white" : "border-line bg-white")}>
                  {label}
                </button>
              ))}
            </div>
          </div>
          <Field label="피드백" className="sm:col-span-2" help="잘한 점 하나, 고칠 점 하나를 쉬운 말로 써 주세요. 수강생에게 그대로 보여요.">
            <textarea className="input min-h-28" maxLength={2000} value={feedback} onChange={(e) => setFeedback(e.target.value)} />
          </Field>
        </div>
        {done && <Notice tone="ok">{done}</Notice>}
        <div className="flex justify-end">
          <Button variant="primary" size="lg" disabled={problems.length > 0} onClick={() => { setError(undefined); setConfirm(true); }}>채점 보내기</Button>
        </div>
        {problems.length > 0 && <p className="text-right text-[12px] text-muted">{problems[0]}</p>}
      </div>

      <ConfirmDialog open={confirm} title="채점 결과를 보낼까요?" confirmLabel="보내기" busy={busy} error={error} onConfirm={grade} onClose={() => setConfirm(false)}
        effects={[
          `${s.student.displayName}님에게 ${passed ? "통과" : "다시 하기"} · ${n}점과 피드백이 알림으로 가요.`,
          passed ? "통과한 과제는 수료 확인서 조건에 들어가요." : "수강생은 사진을 다시 낼 수 있어요.",
        ]}>
        <p className="whitespace-pre-wrap rounded-[12px] bg-stone p-3 text-[13px]">{feedback.trim()}</p>
      </ConfirmDialog>
    </Card>
  );
}

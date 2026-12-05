"use client";
import { useState } from "react";
import type { Report, ReportTarget } from "@sotdam/shared";
import { Async, Badge, Button, Card, ConfirmDialog, Empty, Field, Notice, PageHeader, SplitLayout, cx, type Tone } from "@/components/ui";
import { api, errorMessage, WEB_URL } from "@/lib/api";
import { dateTimeLabel } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";

const TARGET_LABEL: Record<ReportTarget, string> = { RECIPE: "레시피", COOK: "조리 인증·후기", THREAD: "커뮤니티 글", ANSWER: "답변", USER: "회원", JOB: "채용 공고" };
const STATUS_LABEL: Record<Report["status"], string> = { OPEN: "열림", DISMISSED: "기각", ACTIONED: "조치함" };
const STATUS_TONE: Record<Report["status"], Tone> = { OPEN: "saffron", DISMISSED: "neutral", ACTIONED: "olive" };
const HIDE_EFFECT: Record<ReportTarget, string> = {
  RECIPE: "레시피가 '숨김' 상태가 되어 목록·검색·상세에서 빠져요.",
  COOK: "이 조리 인증·후기가 숨겨져요.",
  THREAD: "이 커뮤니티 글이 숨겨져요.",
  ANSWER: "이 답변이 숨겨져요. 채택된 답변이었다면 질문은 다시 '답변 대기'가 돼요.",
  JOB: "이 채용 공고가 숨겨져 목록·상세에서 빠져요.",
  USER: "회원은 기록만 남아요(정지는 '회원' 화면에서 따로 해요).",
};

/** 사용자 웹에서 대상을 볼 수 있는 주소(알 수 있는 경우만). */
function targetLink(r: Report): string | undefined {
  const base = WEB_URL.replace(/\/$/, "");
  if (r.targetType === "RECIPE") return `${base}/recipes/${r.targetId}`;
  if (r.targetType === "THREAD") return `${base}/community/${r.targetId}`;
  if (r.targetType === "JOB") return `${base}/jobs/${r.targetId}`;
  return undefined;
}

export default function ReportsPage() {
  const [tab, setTab] = useState<"OPEN" | "ALL">("OPEN");
  const list = useLoad(() => api.master.reports(tab), [tab]);
  const [selId, setSelId] = useState<number>();
  const [note, setNote] = useState("");
  const [action, setAction] = useState<"DISMISS" | "HIDE_TARGET">();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [done, setDone] = useState<string>();

  const sel = list.data?.find((r) => r.id === selId);

  function pick(r: Report) { setSelId(r.id); setNote(r.note ?? ""); setError(undefined); setDone(undefined); }

  async function resolve() {
    if (!sel || !action) return;
    setBusy(true); setError(undefined);
    try {
      const res = await api.master.resolveReport(sel.id, { action, note: note.trim() || undefined });
      const sameTarget = (r: Report) => r.targetType === sel.targetType && r.targetId === sel.targetId && r.status === "OPEN";
      list.setData((prev) => {
        const arr = prev ?? [];
        if (tab === "OPEN") return arr.filter((r) => r.id !== sel.id && !sameTarget(r));
        const closed: Report["status"] = action === "HIDE_TARGET" ? "ACTIONED" : "DISMISSED";
        return arr.map((r) => (r.id === res.id ? res : sameTarget(r) ? { ...r, status: closed } : r));
      });
      setDone(action === "DISMISS" ? "신고를 기각했어요." : `${TARGET_LABEL[sel.targetType]}을(를) 숨겼어요.`);
      if (tab === "OPEN") setSelId(undefined);
      setAction(undefined);
    } catch (e) { setError(errorMessage(e)); }
    finally { setBusy(false); }
  }

  const detail = !sel ? (
    <div className="rounded-[18px] border border-dashed border-line px-5 py-12 text-center">
      <p className="text-[15px] font-bold">신고를 골라 주세요</p>
      <p className="mt-1 text-[13px] text-muted">왼쪽 목록에서 신고를 누르면 여기서 내용을 보고 처리해요.</p>
    </div>
  ) : (
    <Card title={`${TARGET_LABEL[sel.targetType]} #${sel.targetId}`} desc={`신고 ${dateTimeLabel(sel.createdAt)}`} actions={<Badge tone={STATUS_TONE[sel.status]}>{STATUS_LABEL[sel.status]}</Badge>}>
      <div className="space-y-3 text-[14px]">
        <div>
          <p className="label">대상 미리보기</p>
          <p className="whitespace-pre-wrap rounded-[12px] bg-stone px-3 py-2 text-[13px] leading-relaxed">{sel.preview || "미리보기가 없어요."}</p>
          {targetLink(sel) && <a className="mt-1 inline-block text-[13px] font-semibold text-olive underline-offset-2 hover:underline" href={targetLink(sel)} target="_blank" rel="noreferrer">사용자 화면에서 보기 ↗</a>}
        </div>
        <div>
          <p className="label">신고 사유</p>
          <p className="whitespace-pre-wrap text-[13px] leading-relaxed">{sel.reason}</p>
          <p className="mt-1 text-[12px] text-muted">신고한 사람: {sel.reporter.displayName} (#{sel.reporter.id})</p>
        </div>
        {sel.status === "OPEN" ? (
          <>
            <Field label="처리 메모 (선택)" help="운영 기록용이에요.">
              <textarea className="input min-h-20" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="lg" className="flex-1" onClick={() => { setError(undefined); setAction("DISMISS"); }}>기각</Button>
              <Button variant="dark" size="lg" className="flex-1" onClick={() => { setError(undefined); setAction("HIDE_TARGET"); }}>대상 숨기기</Button>
            </div>
          </>
        ) : sel.note ? <p className="text-[13px] text-muted">메모: {sel.note}</p> : null}
      </div>
    </Card>
  );

  return (
    <>
      <PageHeader title="신고" desc="사용자가 신고한 레시피·후기·글·답변·공고·회원을 확인하고 처리해요." actions={<Button variant="outline" className="min-h-12" onClick={list.reload}>새로고침</Button>} />
      <div className="mb-3 flex gap-1.5" role="tablist" aria-label="신고 상태">
        {(["OPEN", "ALL"] as const).map((t) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => { setTab(t); setSelId(undefined); }}
            className={cx("min-h-12 rounded-full border px-4 text-[14px] font-semibold", tab === t ? "border-ink bg-ink text-white" : "border-line bg-white")}>
            {t === "OPEN" ? "열린 신고" : "전체"}
          </button>
        ))}
      </div>
      {done && <div className="mb-3"><Notice tone="ok">{done}</Notice></div>}
      <SplitLayout asideLabel="신고 상세" aside={detail}>
        <Async state={list} rows={6} empty={(d) => (d.length === 0 ? <Empty title={tab === "OPEN" ? "처리할 신고가 없어요" : "신고가 없어요"} /> : null)}>
          {(d) => (
            <ul className="space-y-2">
              {d.map((r) => (
                <li key={r.id}>
                  <button type="button" onClick={() => pick(r)} aria-pressed={r.id === selId}
                    className={cx("block min-h-12 w-full rounded-[16px] border bg-white p-3 text-left transition-colors", r.id === selId ? "border-ink" : "border-line hover:border-ink/40")}>
                    <span className="flex flex-wrap items-center gap-1.5">
                      <Badge>{TARGET_LABEL[r.targetType] ?? r.targetType}</Badge>
                      <Badge tone={STATUS_TONE[r.status]}>{STATUS_LABEL[r.status]}</Badge>
                      <span className="text-[12px] text-muted">{dateTimeLabel(r.createdAt)} · {r.reporter.displayName}</span>
                    </span>
                    <span className="mt-1.5 block truncate text-[14px] font-semibold">{r.preview || `#${r.targetId}`}</span>
                    <span className="mt-0.5 block truncate text-[13px] text-muted">사유: {r.reason}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Async>
      </SplitLayout>

      <ConfirmDialog
        open={!!action && !!sel}
        title={action === "DISMISS" ? "신고를 기각할까요?" : "대상을 숨길까요?"}
        confirmLabel={action === "DISMISS" ? "기각" : "숨기기"}
        danger={action === "HIDE_TARGET"}
        busy={busy}
        error={error}
        onConfirm={resolve}
        onClose={() => setAction(undefined)}
        effects={sel && action === "HIDE_TARGET" ? [
          HIDE_EFFECT[sel.targetType],
          "같은 대상의 다른 열린 신고도 함께 '조치함'으로 닫혀요.",
          "신고한 사람 모두에게 처리 결과 알림이 가요.",
        ] : [
          "대상은 그대로 두고 신고를 '기각'으로 닫아요. 같은 대상의 다른 열린 신고도 함께 닫혀요.",
          "신고한 사람 모두에게 처리 결과 알림이 가요.",
        ]}
      >
        {sel && <p><b>{TARGET_LABEL[sel.targetType]} #{sel.targetId}</b> · {sel.preview?.slice(0, 80)}</p>}
      </ConfirmDialog>
    </>
  );
}

"use client";
import { useState } from "react";
import { levelLabel, type Level, type LiveInput, type LiveSession } from "@sotdam/shared";
import { Async, Badge, Button, Card, ConfirmDialog, Empty, Field, Loading, Modal, Notice, PageHeader, TableWrap, Toggle, ErrorState } from "@/components/ui";
import { FileUpload } from "@/components/upload";
import { rowBtn, Tabs } from "@/components/v4";
import { api, errorMessage, fieldErrors } from "@/lib/api";
import { dateTimeLabel, localToIso, num, won } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";
import { httpsProblem, isoToLocal, LIVE_PRICE_STEPS, liveStatusLabel, liveStatusTone } from "@/lib/v4";

type Form = {
  title: string; summary: string; coverUrl: string; coverUploadId?: string; classId: string; startsAt: string; minutes: string;
  priceKrw: string; includedInMaster: boolean; capacity: string; level: Level; streamUrl: string;
};
const blank = (): Form => ({
  title: "", summary: "", coverUrl: "", classId: "", startsAt: "", minutes: "60", priceKrw: "0", includedInMaster: true, capacity: "", level: "EASY", streamUrl: "",
});
const fromLive = (l: LiveSession): Form => ({
  title: l.title, summary: l.summary, coverUrl: l.coverUrl ?? "", classId: l.classId ? String(l.classId) : "", startsAt: isoToLocal(l.startsAt),
  minutes: String(l.minutes), priceKrw: String(l.priceKrw), includedInMaster: l.includedInMaster, capacity: l.capacity ? String(l.capacity) : "",
  level: l.level, streamUrl: "",
});

export default function StudioLivesPage() {
  const list = useLoad(() => api.studio.lives(), []);
  const classes = useLoad(() => api.studio.classes(), []);
  const [tab, setTab] = useState<"UPCOMING" | "PAST">("UPCOMING");
  const [editing, setEditing] = useState<{ id?: number; f: Form }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [fe, setFe] = useState<Record<string, string>>({});
  const [streamTouched, setStreamTouched] = useState(false);
  const [cancelTarget, setCancelTarget] = useState<LiveSession>();
  const [cancelErr, setCancelErr] = useState<string>();
  const [replayTarget, setReplayTarget] = useState<LiveSession>();
  const [attendeesOf, setAttendeesOf] = useState<LiveSession>();

  const upsert = (l: LiveSession) => list.setData((prev) => {
    const arr = prev ?? [];
    return arr.some((x) => x.id === l.id) ? arr.map((x) => (x.id === l.id ? l : x)) : [l, ...arr];
  });

  const f = editing?.f;
  const setF = (patch: Partial<Form>) => setEditing((e) => (e ? { ...e, f: { ...e.f, ...patch } } : e));
  const streamErr = f ? httpsProblem(f.streamUrl, "방송 주소") : undefined;

  function open(l?: LiveSession) {
    setEditing({ id: l?.id, f: l ? fromLive(l) : blank() });
    setError(undefined); setFe({}); setStreamTouched(false);
  }

  async function save() {
    if (!editing || !f) return;
    setError(undefined); setFe({}); setStreamTouched(true);
    const minutes = Number(f.minutes);
    if (!f.title.trim() || !f.summary.trim()) { setError("제목과 소개를 입력해 주세요."); return; }
    if (!f.startsAt || new Date(f.startsAt).getTime() <= Date.now()) { setError("시작 시각은 지금보다 뒤여야 해요."); return; }
    if (!(minutes >= 10 && minutes <= 480)) { setError("진행 시간은 10~480분이에요."); return; }
    if (f.capacity && !(Number(f.capacity) >= 1 && Number(f.capacity) <= 10000)) { setError("정원은 1~10,000명이에요. 제한이 없으면 비워 두세요."); return; }
    if (streamErr) { setError(streamErr); return; }
    const body: LiveInput = {
      title: f.title.trim(), summary: f.summary.trim(), coverUploadId: f.coverUploadId, classId: f.classId ? Number(f.classId) : undefined,
      startsAt: localToIso(f.startsAt), minutes, priceKrw: Number(f.priceKrw), includedInMaster: f.includedInMaster,
      capacity: f.capacity ? Number(f.capacity) : undefined, level: f.level, streamUrl: f.streamUrl.trim(),
    };
    setBusy(true);
    try {
      const l = editing.id ? await api.studio.updateLive(editing.id, body) : await api.studio.createLive(body);
      upsert(l);
      setEditing(undefined);
    } catch (e) { setError(errorMessage(e)); setFe(fieldErrors(e)); }
    finally { setBusy(false); }
  }

  async function doCancel() {
    if (!cancelTarget) return;
    setBusy(true); setCancelErr(undefined);
    try { upsert(await api.studio.cancelLive(cancelTarget.id)); setCancelTarget(undefined); }
    catch (e) { setCancelErr(errorMessage(e)); }
    finally { setBusy(false); }
  }

  const className = (id?: number) => classes.data?.find((c) => c.id === id)?.title;

  return (
    <>
      <PageHeader
        title="라이브"
        desc="정해진 시간에 함께 만드는 실시간 강좌예요. 방송은 쓰시는 방송 서비스에서 하고, 여기엔 주소만 넣어요. 입장 링크는 시작 10분 전부터 권한 있는 사람에게만 열려요. 유료 라이브는 순매출의 80%가 정산돼요."
        actions={<Button variant="primary" size="lg" onClick={() => open()}>라이브 만들기</Button>}
      />
      <Tabs label="라이브 구분" value={tab} onChange={setTab} items={[{ value: "UPCOMING", label: "예정·방송 중" }, { value: "PAST", label: "끝남·취소" }]} />
      <Card pad={false}>
        <Async state={list} empty={(d) => (d.length === 0 ? <div className="p-4"><Empty title="아직 만든 라이브가 없어요" desc="첫 라이브를 만들어 보세요. 무료로 열거나 정해진 가격 단계 중에서 고를 수 있어요." action={<Button variant="dark" size="lg" onClick={() => open()}>라이브 만들기</Button>} /></div> : null)}>
          {(d) => {
            const rows = d.filter((l) => (tab === "UPCOMING" ? l.status === "SCHEDULED" || l.status === "LIVE" : l.status === "ENDED" || l.status === "CANCELED"))
              .sort((a, b) => (tab === "UPCOMING" ? a.startsAt.localeCompare(b.startsAt) : b.startsAt.localeCompare(a.startsAt)));
            if (rows.length === 0) return <div className="p-4"><Empty title={tab === "UPCOMING" ? "예정된 라이브가 없어요" : "끝난 라이브가 없어요"} /></div>;
            return (
              <TableWrap>
                <table className="tbl">
                  <thead><tr><th>라이브</th><th>상태</th><th>시작</th><th className="num">가격</th><th className="num">참석 신청</th><th>다시 보기</th><th className="text-right">관리</th></tr></thead>
                  <tbody>
                    {rows.map((l) => (
                      <tr key={l.id}>
                        <td><div className="flex items-center gap-3">
                          {l.coverUrl ? <img src={l.coverUrl} alt="" className="size-10 rounded-[10px] bg-stone object-cover" /> : <span className="size-10 rounded-[10px] bg-stone" aria-hidden />}
                          <div className="min-w-0">
                            <p className="truncate font-semibold">{l.title}</p>
                            <p className="truncate text-[12px] text-muted">{levelLabel[l.level]} · {l.minutes}분{l.classId ? ` · 클래스 ${className(l.classId) ?? `#${l.classId}`}` : ""}</p>
                          </div>
                        </div></td>
                        <td><Badge tone={liveStatusTone[l.status]}>{liveStatusLabel[l.status]}</Badge></td>
                        <td className="whitespace-nowrap text-[13px]">{dateTimeLabel(l.startsAt)}</td>
                        <td className="num whitespace-nowrap">{l.priceKrw === 0 ? "무료" : won(l.priceKrw)}{l.includedInMaster && <><br /><span className="text-[12px] text-muted">마스터 패스 무료</span></>}</td>
                        <td className="num">{num(l.rsvpCount)}{l.capacity ? <span className="text-muted"> / {num(l.capacity)}</span> : ""}</td>
                        <td className="text-[13px]">{l.status === "ENDED" ? (l.replayAvailable ? <Badge tone="sage">연결됨</Badge> : <span className="text-muted">없음</span>) : <span className="text-muted">–</span>}</td>
                        <td className="text-right">
                          <div className="flex justify-end gap-1">
                            <Button className={rowBtn} variant="outline" onClick={() => setAttendeesOf(l)}>참석자</Button>
                            {l.status === "SCHEDULED" && <Button className={rowBtn} variant="outline" onClick={() => open(l)}>고치기</Button>}
                            {(l.status === "SCHEDULED" || l.status === "LIVE") && <Button className={rowBtn} variant="danger" onClick={() => { setCancelTarget(l); setCancelErr(undefined); }}>취소</Button>}
                            {l.status === "ENDED" && <Button className={rowBtn} variant="dark" onClick={() => setReplayTarget(l)}>다시 보기 연결</Button>}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableWrap>
            );
          }}
        </Async>
      </Card>

      <Modal wide open={!!editing} onClose={() => setEditing(undefined)} title={editing?.id ? "라이브 고치기" : "라이브 만들기"} footer={<>
        <Button variant="ghost" className="min-h-12" onClick={() => setEditing(undefined)}>닫기</Button>
        <Button variant="dark" size="lg" onClick={save} busy={busy}>{editing?.id ? "저장" : "만들기"}</Button>
      </>}>
        {f && (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="제목" className="sm:col-span-2" error={fe.title}><input className="input" maxLength={120} value={f.title} onChange={(e) => setF({ title: e.target.value })} placeholder="예: 막걸리 첫 빚기 같이 해요" /></Field>
              <Field label="소개" className="sm:col-span-2" error={fe.summary} help="무엇을 만들고, 무엇을 미리 준비하면 되는지 적어 주세요.">
                <textarea className="input min-h-20" maxLength={1000} value={f.summary} onChange={(e) => setF({ summary: e.target.value })} />
              </Field>
              <Field label="표지 사진" className="sm:col-span-2">
                <FileUpload purpose="LIVE_COVER" label="표지 사진" allowUrl={false} value={f.coverUrl} onChange={(url, up) => setF({ coverUrl: url, coverUploadId: up?.id })} />
              </Field>
              <Field label="연결할 클래스" help="클래스에 딸린 라이브면 그 클래스 구매자는 무료로 봐요.">
                <select className="input" value={f.classId} onChange={(e) => setF({ classId: e.target.value })}>
                  <option value="">연결 안 함</option>
                  {(classes.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
                </select>
              </Field>
              <Field label="난이도">
                <select className="input" value={f.level} onChange={(e) => setF({ level: e.target.value as Level })}>
                  {(Object.keys(levelLabel) as Level[]).map((l) => <option key={l} value={l}>{levelLabel[l]}</option>)}
                </select>
              </Field>
              <Field label="시작 시각" error={fe.startsAt}><input className="input" type="datetime-local" value={f.startsAt} onChange={(e) => setF({ startsAt: e.target.value })} /></Field>
              <Field label="진행 시간(분)" error={fe.minutes} help="10~480분"><input className="input" type="number" min={10} max={480} step={5} value={f.minutes} onChange={(e) => setF({ minutes: e.target.value })} /></Field>
              <Field label="가격(원, 부가세 포함)" error={fe.priceKrw} help="정해진 단계 중에서 골라요. 앱에서는 웹 결제로 연결돼요.">
                <select className="input" value={f.priceKrw} onChange={(e) => setF({ priceKrw: e.target.value })}>
                  {LIVE_PRICE_STEPS.map((p) => <option key={p} value={p}>{p === 0 ? "무료" : won(p)}</option>)}
                </select>
              </Field>
              <Field label="정원" error={fe.capacity} help="비워 두면 제한 없음"><input className="input" type="number" min={1} max={10000} value={f.capacity} onChange={(e) => setF({ capacity: e.target.value })} /></Field>
              <div className="sm:col-span-2">
                <Toggle checked={f.includedInMaster} onChange={(v) => setF({ includedInMaster: v })} label="마스터 패스 회원은 무료로 보기" desc="켜 두면 마스터 패스 구독자는 결제 없이 참석할 수 있어요." />
              </div>
              <Field
                label="방송 주소"
                className="sm:col-span-2"
                error={(streamTouched || f.streamUrl) && streamErr ? streamErr : fe.streamUrl}
                help={editing?.id ? "안전을 위해 저장된 방송 주소는 다시 보여 주지 않아요. 고칠 때마다 다시 넣어 주세요." : "쓰시는 방송 서비스의 시청 주소(https)를 넣어 주세요. 참석자에게만, 시작 10분 전부터 보여요."}
              >
                <input className="input" type="url" inputMode="url" placeholder="https://" value={f.streamUrl} onBlur={() => setStreamTouched(true)} onChange={(e) => setF({ streamUrl: e.target.value })} aria-invalid={!!((streamTouched || f.streamUrl) && streamErr)} />
              </Field>
            </div>
            {error && <Notice tone="neutral">{error}</Notice>}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={!!cancelTarget}
        title="이 라이브를 취소할까요?"
        confirmLabel="라이브 취소"
        danger
        busy={busy}
        error={cancelErr}
        onConfirm={doCancel}
        onClose={() => setCancelTarget(undefined)}
        effects={[
          "참석 신청한 분들께 취소 알림이 가요.",
          "결제한 분들은 자동으로 전액 환불돼요.",
          "취소한 라이브는 다시 열거나 고칠 수 없어요.",
        ]}
      >
        <p><b>{cancelTarget?.title}</b> · {dateTimeLabel(cancelTarget?.startsAt)} · 참석 신청 {num(cancelTarget?.rsvpCount)}명</p>
      </ConfirmDialog>

      {replayTarget && <ReplayModal live={replayTarget} onClose={() => setReplayTarget(undefined)} onSaved={(l) => { upsert(l); setReplayTarget(undefined); }} />}
      {attendeesOf && <AttendeesModal live={attendeesOf} onClose={() => setAttendeesOf(undefined)} />}
    </>
  );
}

function ReplayModal({ live, onClose, onSaved }: { live: LiveSession; onClose: () => void; onSaved: (l: LiveSession) => void }) {
  const [mode, setMode] = useState<"LESSON" | "URL">(live.classId ? "LESSON" : "URL");
  const lessons = useLoad(() => api.studio.lessons(live.classId!), [live.classId], !!live.classId);
  const [lessonId, setLessonId] = useState(live.replayLessonId ? String(live.replayLessonId) : "");
  const [url, setUrl] = useState(live.replayUrl ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const urlErr = httpsProblem(url, "다시 보기 주소");

  async function save() {
    setError(undefined);
    if (mode === "LESSON" && !lessonId) { setError("연결할 강의를 골라 주세요."); return; }
    if (mode === "URL" && urlErr) { setError(urlErr); return; }
    setBusy(true);
    try { onSaved(await api.studio.liveReplay(live.id, mode === "LESSON" ? { lessonId: Number(lessonId) } : { replayUrl: url.trim() })); }
    catch (e) { setError(errorMessage(e)); }
    finally { setBusy(false); }
  }

  return (
    <Modal open onClose={onClose} title="다시 보기 연결" footer={<>
      <Button variant="ghost" className="min-h-12" onClick={onClose}>닫기</Button>
      <Button variant="dark" size="lg" onClick={save} busy={busy}>연결</Button>
    </>}>
      <div className="space-y-3">
        <p className="text-[14px]"><b>{live.title}</b>을(를) 본 권한이 있는 분들이 다시 볼 수 있게 연결해요.</p>
        {live.classId && <Tabs label="연결 방식" value={mode} onChange={setMode} items={[{ value: "LESSON", label: "클래스 강의" }, { value: "URL", label: "외부 주소" }]} />}
        {mode === "LESSON" && live.classId ? (
          lessons.loading ? <Loading rows={2} /> : lessons.error ? <ErrorState message={lessons.error} onRetry={lessons.reload} /> : (
            <Field label="강의" help="연결한 클래스의 강의 중에서 골라요. 강의를 먼저 올려 두세요.">
              <select className="input" value={lessonId} onChange={(e) => setLessonId(e.target.value)}>
                <option value="">강의를 골라 주세요</option>
                {(lessons.data ?? []).map((ls) => <option key={ls.id} value={ls.id}>{ls.order}. {ls.title}</option>)}
              </select>
            </Field>
          )
        ) : (
          <Field label="다시 보기 주소" error={url && urlErr ? urlErr : undefined} help="https 주소만 넣을 수 있어요. 권한 있는 분에게만 보여요.">
            <input className="input" type="url" placeholder="https://" value={url} onChange={(e) => setUrl(e.target.value)} />
          </Field>
        )}
        {error && <Notice tone="neutral">{error}</Notice>}
      </div>
    </Modal>
  );
}

function AttendeesModal({ live, onClose }: { live: LiveSession; onClose: () => void }) {
  const list = useLoad(() => api.studio.liveAttendees(live.id), [live.id]);
  return (
    <Modal open onClose={onClose} title={`참석자 · ${live.title}`} footer={<Button variant="ghost" className="min-h-12" onClick={onClose}>닫기</Button>}>
      <Async state={list} empty={(d) => (d.length === 0 ? <Empty title="아직 참석 신청한 분이 없어요" /> : null)}>
        {(d) => (
          <>
            <p className="mb-2 text-[13px] text-muted">총 {num(d.length)}명 · 결제 {num(d.filter((a) => a.paid).length)}명</p>
            <TableWrap>
              <table className="tbl">
                <thead><tr><th>이름</th><th>신청 시각</th><th>결제</th></tr></thead>
                <tbody>
                  {d.map((a) => (
                    <tr key={a.user.id}><td className="font-semibold">{a.user.displayName}</td><td className="text-[13px]">{dateTimeLabel(a.rsvpAt)}</td><td>{a.paid ? <Badge tone="olive">결제</Badge> : <span className="text-muted">무료·권한</span>}</td></tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          </>
        )}
      </Async>
    </Modal>
  );
}

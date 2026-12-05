"use client";
import { useParams } from "next/navigation";
import { useState } from "react";
import type { ClassLesson } from "@sotdam/shared";
import { Async, Badge, Button, Card, ConfirmDialog, Empty, Field, LinkButton, Notice, PageHeader, SplitLayout, Toggle, cx } from "@/components/ui";
import { FileUpload } from "@/components/upload";
import { api, errorMessage, fieldErrors } from "@/lib/api";
import { won } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";

type StudioLesson = ClassLesson & { videoUrl?: string };
type Form = {
  id?: number;
  title: string;
  minutes: string;
  preview: boolean;
  source: "UPLOAD" | "URL" | "KEEP";
  videoUploadId?: string;
  uploadedUrl: string;
  videoUrl: string;
  assignment: string;
};
const blank = (): Form => ({ title: "", minutes: "10", preview: false, source: "UPLOAD", uploadedUrl: "", videoUrl: "", assignment: "" });

const sortLessons = (l: StudioLesson[]) => [...l].sort((a, b) => a.order - b.order);

export default function ClassLessonsPage() {
  const { id } = useParams<{ id: string }>();
  const cid = Number(id);
  const course = useLoad(async () => (await api.studio.classes()).find((c) => c.id === cid), [cid]);
  const lessons = useLoad(
    () => (Number.isFinite(cid) ? api.studio.lessons(cid).then(sortLessons) : Promise.reject(new Error("잘못된 클래스 번호예요."))),
    [cid],
  );

  const [open, setOpen] = useState(false);
  const [f, setF] = useState<Form>(blank);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [fe, setFe] = useState<Record<string, string>>({});
  const [del, setDel] = useState<StudioLesson>();
  const [delBusy, setDelBusy] = useState(false);
  const [delError, setDelError] = useState<string>();
  const [moving, setMoving] = useState(false);
  const [listError, setListError] = useState<string>();

  function openNew() {
    setF(blank()); setError(undefined); setFe({}); setOpen(true);
  }
  function openEdit(l: StudioLesson) {
    setF({
      id: l.id, title: l.title, minutes: String(l.minutes), preview: l.preview,
      source: l.hasVideo ? "KEEP" : "UPLOAD", uploadedUrl: "", videoUrl: "", assignment: l.assignment ?? "",
    });
    setError(undefined); setFe({}); setOpen(true);
  }

  async function save() {
    setError(undefined); setFe({});
    const minutes = Number(f.minutes);
    if (!f.title.trim()) { setError("강의 이름을 써 주세요."); return; }
    if (!(minutes > 0)) { setError("강의 길이(분)를 써 주세요."); return; }
    if (f.source === "URL" && !/^https?:\/\//.test(f.videoUrl.trim())) { setError("영상 주소는 https://로 시작해야 해요."); return; }
    setBusy(true);
    try {
      const current = lessons.data ?? [];
      const saved = await api.studio.saveLesson(cid, {
        id: f.id,
        title: f.title.trim(),
        minutes: Math.round(minutes),
        preview: f.preview,
        videoUploadId: f.source === "UPLOAD" ? f.videoUploadId : undefined,
        videoUrl: f.source === "URL" ? f.videoUrl.trim() : undefined,
        order: f.id ? current.find((l) => l.id === f.id)?.order : current.length + 1,
      });
      // 과제는 따로 저장한다("" = 과제 지우기). 바뀐 경우에만 보낸다.
      const prevAssignment = (f.id ? current.find((l) => l.id === f.id)?.assignment : undefined) ?? "";
      const nextAssignment = f.assignment.trim();
      if (nextAssignment !== prevAssignment.trim()) {
        await api.studio.lessonAssignment(cid, saved.id, nextAssignment);
        saved.assignment = nextAssignment || undefined;
      }
      lessons.setData((prev) => {
        const list = prev ?? [];
        const merged = list.some((l) => l.id === saved.id)
          ? list.map((l) => (l.id === saved.id ? { ...l, ...saved } : l))
          : [...list, saved];
        return sortLessons(merged);
      });
      setOpen(false);
    } catch (e) { setError(errorMessage(e)); setFe(fieldErrors(e)); }
    finally { setBusy(false); }
  }

  async function remove() {
    if (!del) return;
    setDelBusy(true); setDelError(undefined);
    try {
      await api.studio.deleteLesson(cid, del.id);
      lessons.setData((prev) => (prev ?? []).filter((l) => l.id !== del.id));
      if (f.id === del.id) setOpen(false);
      setDel(undefined);
    } catch (e) { setDelError(errorMessage(e)); }
    finally { setDelBusy(false); }
  }

  /** 순서 바꾸기: 두 강의의 order를 서로 바꿔 저장한다. 영상은 보내지 않아 그대로 둔다. */
  async function move(i: number, d: -1 | 1) {
    const list = lessons.data ?? [];
    const j = i + d;
    if (j < 0 || j >= list.length) return;
    const a = list[i], b = list[j];
    const next = list.map((l, k) => (k === i ? { ...b, order: i + 1 } : k === j ? { ...a, order: j + 1 } : { ...l, order: k + 1 }));
    const prev = list;
    lessons.setData(next);
    setMoving(true); setListError(undefined);
    try {
      const changed = next.filter((l, k) => prev[k].id !== l.id || prev[k].order !== l.order);
      await Promise.all(changed.map((l) => api.studio.saveLesson(cid, { id: l.id, title: l.title, minutes: l.minutes, preview: l.preview, order: l.order })));
    } catch (e) {
      lessons.setData(prev);
      setListError(errorMessage(e));
    } finally { setMoving(false); }
  }

  const totalMinutes = (lessons.data ?? []).reduce((a, l) => a + l.minutes, 0);

  const list = (
    <Card pad={false} title={lessons.data ? `강의 ${lessons.data.length}개 · 모두 ${totalMinutes}분` : "강의 목록"}>
      <div className="p-3">
        <Async state={lessons} rows={4} empty={(d) => (d.length === 0 ? <Empty title="아직 강의가 없어요" desc="mp4 영상은 500MB까지 올릴 수 있어요." /> : null)}>
          {(d) => (
            <ol className="space-y-1.5" aria-label="강의 순서">
              {d.map((l, i) => {
                const active = open && f.id === l.id;
                return (
                  <li key={l.id} className={cx("rounded-[14px] border p-2 transition-colors duration-200", active ? "border-ink" : "border-line")}>
                    <div className="flex items-center gap-2">
                      <span className="w-6 shrink-0 text-center text-[13px] font-bold tabular-nums">{i + 1}</span>
                      <button type="button" className="min-h-12 min-w-0 flex-1 text-left" onClick={() => openEdit(l)} aria-current={active || undefined}>
                        <span className="block truncate text-[14px] font-semibold">{l.title}</span>
                        <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[12px] text-muted">
                          {l.minutes}분 · {l.hasVideo ? "영상 있음" : "영상 없음"}{l.preview && <Badge tone="sage">미리보기</Badge>}{l.assignment && <Badge>과제</Badge>}
                        </span>
                      </button>
                      <div className="flex shrink-0 flex-col">
                        <button type="button" className="min-h-6 rounded-full px-2 text-muted hover:bg-stone disabled:opacity-30" disabled={i === 0 || moving} onClick={() => move(i, -1)} aria-label={`${l.title} 위로`}>↑</button>
                        <button type="button" className="min-h-6 rounded-full px-2 text-muted hover:bg-stone disabled:opacity-30" disabled={i === d.length - 1 || moving} onClick={() => move(i, 1)} aria-label={`${l.title} 아래로`}>↓</button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </Async>
        <Button variant="outline" size="lg" className="mt-3 w-full" onClick={openNew}>+ 강의 추가</Button>
      </div>
    </Card>
  );

  return (
    <>
      <PageHeader
        title={course.data?.title ?? "강의 관리"}
        desc={<>강의를 올리고 순서를 정해요. &apos;미리보기&apos;를 켠 강의는 사지 않은 사람도 볼 수 있어요.{course.data && <> · 가격 {won(course.data.priceKrw)}</>}</>}
        actions={<LinkButton href="/studio/classes">목록</LinkButton>}
      />
      {listError && <div className="mb-3"><Notice tone="neutral" title="순서를 바꾸지 못했어요">{listError}</Notice></div>}
      <SplitLayout asideLabel="강의 목록" aside={list}>
        {!open ? (
          <div className="fade-in rounded-[18px] border border-dashed border-line px-6 py-14 text-center">
            <p className="font-serif text-[20px] font-bold">{lessons.data?.length ? "고칠 강의를 골라 주세요" : "첫 강의를 올려 볼까요?"}</p>
            <p className="mx-auto mt-1 max-w-md text-[14px] text-muted">오른쪽 목록에서 강의를 누르면 여기서 고칠 수 있어요. ↑↓로 순서를 바꿔요.</p>
            <Button variant="primary" size="lg" className="mt-5" onClick={openNew}>강의 추가</Button>
          </div>
        ) : (
          <Card
            className="slide-up"
            title={f.id ? "강의 고치기" : "새 강의"}
            actions={f.id ? <Button size="sm" variant="ghost" className="min-h-12" onClick={() => { const l = lessons.data?.find((x) => x.id === f.id); if (l) { setDelError(undefined); setDel(l); } }}>삭제</Button> : undefined}
          >
            <div className="grid gap-4 sm:grid-cols-[1fr_140px]">
              <Field label="강의 이름" error={fe.title}><input className="input" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} maxLength={80} /></Field>
              <Field label="길이(분)" error={fe.minutes}><input className="input" type="number" min={1} value={f.minutes} onChange={(e) => setF({ ...f, minutes: e.target.value })} /></Field>
              <div className="sm:col-span-2">
                <Toggle checked={f.preview} onChange={(v) => setF({ ...f, preview: v })} label="미리보기로 공개" desc="사지 않은 사람도 이 강의를 볼 수 있어요. 첫 강의를 열어 두면 좋아요." />
              </div>
              <div className="sm:col-span-2">
                <span className="label">영상</span>
                <div className="mb-2 flex flex-wrap gap-1.5" role="radiogroup" aria-label="영상 넣는 방법">
                  {([
                    ...(f.id ? [["KEEP", "지금 영상 그대로"] as const] : []),
                    ["UPLOAD", "파일 올리기"] as const,
                    ["URL", "외부 주소"] as const,
                  ]).map(([k, label]) => (
                    <button key={k} type="button" role="radio" aria-checked={f.source === k} onClick={() => setF({ ...f, source: k })}
                      className={cx("min-h-12 rounded-full border px-4 text-[14px] font-semibold", f.source === k ? "border-ink bg-ink text-white" : "border-line bg-white")}>
                      {label}
                    </button>
                  ))}
                </div>
                {f.source === "UPLOAD" && (
                  <FileUpload
                    purpose="LESSON_VIDEO"
                    label="영상"
                    allowUrl={false}
                    value={f.uploadedUrl}
                    onChange={(url, up) => setF((prev) => ({ ...prev, uploadedUrl: url, videoUploadId: up?.id }))}
                  />
                )}
                {f.source === "URL" && (
                  <Field label="영상 주소" help="유튜브(일부 공개)·비메오 같은 외부 주소. 외부 영상은 시청 시간 집계가 정확하지 않을 수 있어요." error={fe.videoUrl}>
                    <input className="input" type="url" value={f.videoUrl} onChange={(e) => setF({ ...f, videoUrl: e.target.value })} placeholder="https://" />
                  </Field>
                )}
                {f.source === "KEEP" && <p className="help">올려 둔 영상을 그대로 써요.</p>}
              </div>
              <Field label="과제 (선택)" className="sm:col-span-2" error={fe.assignment}
                help="수강생이 사진으로 내는 과제예요. 예: '완성한 김치전을 위에서 찍어 올려 주세요.' 비우면 과제가 없어져요. 낸 과제는 '과제 채점'에서 봐요.">
                <textarea className="input min-h-20" maxLength={500} value={f.assignment} onChange={(e) => setF({ ...f, assignment: e.target.value })} />
              </Field>
            </div>
            {error && <div className="mt-3"><Notice tone="neutral">{error}</Notice></div>}
            <div className="mt-5 flex flex-wrap justify-end gap-2 border-t border-line pt-4">
              <Button variant="ghost" size="lg" onClick={() => setOpen(false)} disabled={busy}>닫기</Button>
              <Button variant="dark" size="lg" onClick={save} busy={busy}>{f.id ? "저장" : "추가"}</Button>
            </div>
          </Card>
        )}
      </SplitLayout>

      <ConfirmDialog open={!!del} title="강의를 삭제할까요?" danger confirmLabel="삭제" busy={delBusy} error={delError} onConfirm={remove} onClose={() => setDel(undefined)}
        effects={["강의와 올린 영상이 지워져요.", "이미 산 사람도 이 강의를 더 볼 수 없어요.", "되돌릴 수 없어요."]}>
        <p><b>{del?.title}</b></p>
      </ConfirmDialog>
    </>
  );
}

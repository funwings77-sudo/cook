"use client";
import { useState } from "react";
import { levelLabel, type ClassCourse, type Level } from "@sotdam/shared";
import { PriceTierSelect } from "@/components/price-tier";
import { Async, Badge, Button, Card, Empty, Field, LinkButton, Modal, Notice, PageHeader, TableWrap, Toggle } from "@/components/ui";
import { FileUpload } from "@/components/upload";
import { api, errorMessage, fieldErrors } from "@/lib/api";
import { DEFAULT_RATES, pct, won } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";

const blank = { title: "", summary: "", coverUrl: "", lessons: "5", minutes: "60", priceKrw: "", level: "EASY" as Level, includedInMaster: true };

export default function ClassesPage() {
  const list = useLoad(() => api.studio.classes(), []);
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(blank);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [fe, setFe] = useState<Record<string, string>>({});

  async function create() {
    setError(undefined); setFe({});
    if (!f.title.trim() || !f.summary.trim()) { setError("클래스 이름과 소개를 써 주세요."); return; }
    if (!f.priceKrw) { setError("가격을 골라 주세요."); return; }
    setBusy(true);
    try {
      const c = await api.studio.createClass({
        title: f.title.trim(), summary: f.summary.trim(), coverUrl: f.coverUrl.trim(),
        lessons: Number(f.lessons) || 0, minutes: Number(f.minutes) || 0, priceKrw: Number(f.priceKrw) || 0,
        level: f.level, includedInMaster: f.includedInMaster,
      });
      list.setData((prev) => [c, ...(prev ?? [])]);
      setOpen(false); setF(blank);
    } catch (e) { setError(errorMessage(e)); setFe(fieldErrors(e)); }
    finally { setBusy(false); }
  }

  return (
    <>
      <PageHeader
        title="클래스"
        desc={`여러 강으로 이어지는 영상 클래스예요. 단품 판매는 순매출의 ${pct(DEFAULT_RATES.classCreatorShare)}, 마스터 패스에 포함하면 클래스 풀(${pct(DEFAULT_RATES.masterClassPool)})에서 시청 시간만큼 받아요.`}
        actions={<Button variant="primary" onClick={() => setOpen(true)}>새 클래스</Button>}
      />
      <Card pad={false}>
        <Async state={list} empty={(d) => (d.length === 0 ? <div className="p-4"><Empty title="아직 클래스가 없어요" desc="레시피 몇 개를 묶어 차근차근 배우는 클래스로 만들어 보세요." /></div> : null)}>
          {(d: ClassCourse[]) => (
            <TableWrap>
              <table className="tbl">
                <thead><tr><th>클래스</th><th>난이도</th><th className="num">강의 수</th><th className="num">총 시간</th><th className="num">가격</th><th>마스터 패스</th><th><span className="sr-only">강의</span></th></tr></thead>
                <tbody>
                  {d.map((c) => (
                    <tr key={c.id}>
                      <td>
                        <div className="flex items-center gap-3">
                          {c.coverUrl ? <img src={c.coverUrl} alt="" className="size-10 rounded-[10px] bg-stone object-cover" /> : <span className="size-10 rounded-[10px] bg-stone" />}
                          <div className="min-w-0"><p className="truncate font-semibold">{c.title}</p><p className="truncate text-[12px] text-muted">{c.summary}</p></div>
                        </div>
                      </td>
                      <td>{levelLabel[c.level]}</td>
                      <td className="num">{c.lessons}강</td>
                      <td className="num">{c.minutes}분</td>
                      <td className="num">{won(c.priceKrw)}</td>
                      <td>{c.includedInMaster ? <Badge tone="sage">포함</Badge> : <Badge>미포함</Badge>}</td>
                      <td className="text-right"><LinkButton href={`/studio/classes/${c.id}`} className="min-h-12">강의 관리</LinkButton></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          )}
        </Async>
      </Card>

      <Modal open={open} onClose={() => setOpen(false)} title="새 클래스" footer={<>
        <Button variant="ghost" onClick={() => setOpen(false)}>취소</Button>
        <Button variant="dark" onClick={create} busy={busy}>만들기</Button>
      </>}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="클래스 이름" className="sm:col-span-2" error={fe.title}><input className="input" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
          <Field label="소개" className="sm:col-span-2" error={fe.summary}><textarea className="input min-h-20" value={f.summary} onChange={(e) => setF({ ...f, summary: e.target.value })} /></Field>
          <Field label="대표 이미지" className="sm:col-span-2" error={fe.coverUrl}><FileUpload purpose="CLASS_COVER" label="대표 이미지" value={f.coverUrl} onChange={(url) => setF((prev) => ({ ...prev, coverUrl: url }))} /></Field>
          <Field label="강의 수"><input className="input" type="number" min={1} value={f.lessons} onChange={(e) => setF({ ...f, lessons: e.target.value })} /></Field>
          <Field label="총 시간(분)"><input className="input" type="number" min={1} value={f.minutes} onChange={(e) => setF({ ...f, minutes: e.target.value })} /></Field>
          <PriceTierSelect value={f.priceKrw} onChange={(v) => setF((prev) => ({ ...prev, priceKrw: v }))} error={fe.priceKrw} />
          <Field label="난이도">
            <select className="input" value={f.level} onChange={(e) => setF({ ...f, level: e.target.value as Level })}>
              {(Object.keys(levelLabel) as Level[]).map((l) => <option key={l} value={l}>{levelLabel[l]}</option>)}
            </select>
          </Field>
          <div className="sm:col-span-2">
            <Toggle checked={f.includedInMaster} onChange={(v) => setF({ ...f, includedInMaster: v })} label="마스터 패스에 포함"
              desc="마스터 패스 구독자는 무료로 보고, 시청 시간(분)만큼 클래스 풀에서 배분받아요." />
          </div>
        </div>
        {error && <div className="mt-3"><Notice tone="neutral">{error}</Notice></div>}
      </Modal>
    </>
  );
}

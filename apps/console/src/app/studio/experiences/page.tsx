"use client";
import { useState } from "react";
import type { Experience } from "@sotdam/shared";
import { BusinessOnly } from "@/components/business-only";
import { Async, Badge, Button, Card, Empty, Field, Modal, Notice, PageHeader, TableWrap, Toggle } from "@/components/ui";
import { FileUpload } from "@/components/upload";
import { api, errorMessage, fieldErrors } from "@/lib/api";
import { DEFAULT_RATES, dateTimeLabel, localToIso, pct, won } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";

type SlotInput = { startsAt: string; capacity: number };
type Slot = { startsAt: string; capacity: string };
const blank = { title: "", summary: "", coverUrl: "", region: "", priceKrw: "", minutes: "90", adultOnly: false };

export default function ExperiencesPage() {
  return <BusinessOnly><Experiences /></BusinessOnly>;
}

function Experiences() {
  const list = useLoad(() => api.studio.experiences(), []);
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(blank);
  const [slots, setSlots] = useState<Slot[]>([{ startsAt: "", capacity: "8" }]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [fe, setFe] = useState<Record<string, string>>({});

  async function create() {
    setError(undefined); setFe({});
    const price = Number(f.priceKrw) || 0;
    if (!f.title.trim() || !f.region.trim() || price <= 0) { setError("체험 이름·지역·가격을 입력해 주세요."); return; }
    const valid = slots.filter((s) => s.startsAt);
    if (valid.length === 0) { setError("예약 가능한 시간을 1개 이상 넣어 주세요."); return; }
    if (valid.some((s) => !(Number(s.capacity) > 0))) { setError("각 시간의 정원을 1명 이상으로 넣어 주세요."); return; }
    if (valid.some((s) => new Date(s.startsAt).getTime() < Date.now())) { setError("지난 시간은 넣을 수 없어요."); return; }
    setBusy(true);
    try {
      const x = await api.studio.createExperience({
        title: f.title.trim(), summary: f.summary.trim(), coverUrl: f.coverUrl.trim(), region: f.region.trim(),
        priceKrw: price, minutes: Number(f.minutes) || 0, adultOnly: f.adultOnly,
        // 계약 타입이 Experience.slots와 생성용 slots를 교차시켜 캐스트가 필요하다(보고서 참고).
        slots: valid.map((s) => ({ startsAt: localToIso(s.startsAt), capacity: Number(s.capacity) })) as unknown as Experience["slots"] & SlotInput[],
      });
      list.setData((prev) => [x, ...(prev ?? [])]);
      setOpen(false); setF(blank); setSlots([{ startsAt: "", capacity: "8" }]);
    } catch (e) { setError(errorMessage(e)); setFe(fieldErrors(e)); }
    finally { setBusy(false); }
  }

  return (
    <>
      <PageHeader
        title="체험"
        desc={`양조장 투어·쿠킹 클래스 같은 오프라인 체험이에요. 예약 수수료 ${pct(DEFAULT_RATES.bookingCommissionRate)}.`}
        actions={<Button variant="primary" onClick={() => setOpen(true)}>체험 등록</Button>}
      />
      <Card pad={false}>
        <Async state={list} empty={(d) => (d.length === 0 ? <div className="p-4"><Empty title="등록한 체험이 없어요" /></div> : null)}>
          {(d: Experience[]) => (
            <TableWrap>
              <table className="tbl">
                <thead><tr><th>체험</th><th>지역</th><th className="num">가격</th><th className="num">시간</th><th>대상</th><th>다가오는 일정</th></tr></thead>
                <tbody>
                  {d.map((x) => {
                    const upcoming = [...x.slots].sort((a, b) => a.startsAt.localeCompare(b.startsAt)).slice(0, 3);
                    return (
                      <tr key={x.id}>
                        <td><div className="flex items-center gap-3">
                          {x.coverUrl ? <img src={x.coverUrl} alt="" className="size-10 rounded-[10px] bg-stone object-cover" /> : <span className="size-10 rounded-[10px] bg-stone" />}
                          <span className="font-semibold">{x.title}</span>
                        </div></td>
                        <td>{x.region}</td>
                        <td className="num">{won(x.priceKrw)}</td>
                        <td className="num">{x.minutes}분</td>
                        <td>{x.adultOnly ? <Badge tone="tomato">성인만</Badge> : <span className="text-muted">전체</span>}</td>
                        <td className="text-[13px]">
                          {upcoming.length === 0 ? <span className="text-muted">일정 없음</span> : upcoming.map((s) => (
                            <div key={s.id} className="whitespace-nowrap">{dateTimeLabel(s.startsAt)} <span className="text-muted">· 남은 {s.remaining}자리</span></div>
                          ))}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </TableWrap>
          )}
        </Async>
      </Card>

      <Modal wide open={open} onClose={() => setOpen(false)} title="체험 등록" footer={<>
        <Button variant="ghost" onClick={() => setOpen(false)}>취소</Button>
        <Button variant="dark" onClick={create} busy={busy}>등록</Button>
      </>}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="체험 이름" className="sm:col-span-2" error={fe.title}><input className="input" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="예: 막걸리 빚기 체험과 양조장 투어" /></Field>
          <Field label="소개" className="sm:col-span-2" error={fe.summary}><textarea className="input min-h-20" value={f.summary} onChange={(e) => setF({ ...f, summary: e.target.value })} /></Field>
          <Field label="대표 이미지" className="sm:col-span-2"><FileUpload purpose="EXPERIENCE" label="대표 이미지" value={f.coverUrl} onChange={(url) => setF((prev) => ({ ...prev, coverUrl: url }))} /></Field>
          <Field label="지역" error={fe.region}><input className="input" value={f.region} onChange={(e) => setF({ ...f, region: e.target.value })} placeholder="예: 경기 양평" /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="1인 가격(원)" error={fe.priceKrw}><input className="input" type="number" min={0} step={1000} value={f.priceKrw} onChange={(e) => setF({ ...f, priceKrw: e.target.value })} /></Field>
            <Field label="소요 시간(분)"><input className="input" type="number" min={10} value={f.minutes} onChange={(e) => setF({ ...f, minutes: e.target.value })} /></Field>
          </div>
          <div className="sm:col-span-2">
            <Toggle checked={f.adultOnly} onChange={(v) => setF({ ...f, adultOnly: v })} label="성인 전용 (양조장 투어·시음 포함)"
              desc="시음이 있으면 꼭 켜 주세요. 성인 인증 회원만 보고 예약할 수 있어요." />
          </div>
        </div>
        <div className="mt-4">
          <p className="label">예약 가능한 시간</p>
          <div className="space-y-2">
            {slots.map((s, i) => (
              <div key={i} className="grid grid-cols-[1fr_110px_auto] items-center gap-2">
                <input className="input" type="datetime-local" aria-label={`일정 ${i + 1} 시작 시각`} value={s.startsAt} onChange={(e) => setSlots(slots.map((x, j) => (j === i ? { ...x, startsAt: e.target.value } : x)))} />
                <div className="flex items-center gap-1">
                  <input className="input" type="number" min={1} aria-label={`일정 ${i + 1} 정원`} value={s.capacity} onChange={(e) => setSlots(slots.map((x, j) => (j === i ? { ...x, capacity: e.target.value } : x)))} />
                  <span className="text-[12px] text-muted">명</span>
                </div>
                <button type="button" className="rounded-full px-2 text-muted hover:bg-stone" aria-label={`일정 ${i + 1} 삭제`} onClick={() => setSlots(slots.filter((_, j) => j !== i))}>✕</button>
              </div>
            ))}
            <Button size="sm" variant="outline" onClick={() => setSlots([...slots, { startsAt: "", capacity: slots.at(-1)?.capacity ?? "8" }])}>+ 시간 추가</Button>
          </div>
        </div>
        {error && <div className="mt-3"><Notice tone="neutral">{error}</Notice></div>}
      </Modal>
    </>
  );
}

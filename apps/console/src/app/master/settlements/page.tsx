"use client";
import { useState } from "react";
import type { Statement } from "@sotdam/shared";
import { Async, Badge, Button, Card, ConfirmDialog, Empty, MonthPicker, Notice, PageHeader, SplitLayout, TableWrap, cx, type Tone } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { dateLabel, monthLabel, shiftMonth, statementStatusLabel, streamName, thisMonth, won } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";

type Row = Awaited<ReturnType<typeof api.master.statements>>[number];
const tone: Record<Statement["status"], Tone> = { OPEN: "neutral", CLOSED: "saffron", PAID: "olive", CARRIED: "sage" };

export default function SettlementsPage() {
  const [month, setMonth] = useState(shiftMonth(thisMonth(), -1)); // 보통 지난달을 마감
  const list = useLoad(() => api.master.statements(month), [month]);
  const [closing, setClosing] = useState(false);
  const [paying, setPaying] = useState<Row>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [result, setResult] = useState<string>();
  const [sel, setSel] = useState<number>();

  async function close() {
    setBusy(true); setError(undefined);
    try {
      const r = await api.master.closeMonth(month);
      setResult(`${monthLabel(month)} 마감: 정산서 ${r.statements.toLocaleString("ko-KR")}건, 지급 예정 ${won(r.totalPayable)}`);
      setClosing(false);
      list.reload();
    } catch (e) { setError(errorMessage(e)); } finally { setBusy(false); }
  }

  async function pay() {
    if (!paying) return;
    setBusy(true); setError(undefined);
    try {
      await api.master.markPaid(paying.id);
      list.setData((prev) => (prev ?? []).map((s) => (s.id === paying.id ? { ...s, status: "PAID" } : s)));
      setPaying(undefined);
    } catch (e) { setError(errorMessage(e)); } finally { setBusy(false); }
  }

  const isFuture = month >= thisMonth();

  return (
    <>
      <PageHeader
        title="정산"
        desc="월을 마감하면 크리에이터·사업자별 정산서가 확정돼요. 최소 지급액 미만은 이월, 개인은 3.3% 원천징수, 사업자는 세금계산서 확인 후 지급해요."
        actions={<>
          <MonthPicker value={month} onChange={(m) => { setMonth(m); setResult(undefined); }} max={thisMonth()} />
          <Button variant="primary" disabled={isFuture} onClick={() => { setError(undefined); setClosing(true); }} title={isFuture ? "진행 중인 달은 마감할 수 없어요" : undefined}>월 마감</Button>
        </>}
      />
      {result && <div className="mb-3"><Notice tone="ok">{result}</Notice></div>}
      <SplitLayout asideLabel="정산서 자세히" aside={<Detail row={list.data?.find((s) => s.id === sel)} onPay={(s) => { setError(undefined); setPaying(s); }} />}>
      <Card pad={false}>
        <Async state={list} rows={8} empty={(d) => (d.length === 0 ? <div className="p-4"><Empty title={`${monthLabel(month)} 정산서가 없어요`} desc={isFuture ? "진행 중인 달이에요." : "아직 마감하지 않았다면 '월 마감'을 눌러 정산서를 만들어요."} /></div> : null)}>
          {(d) => {
            const t = d.reduce((a, s) => ({ gross: a.gross + s.gross, wh: a.wh + s.withholdingTax, vat: a.vat + s.vat, payable: a.payable + s.payable }), { gross: 0, wh: 0, vat: 0, payable: 0 });
            const unpaid = d.filter((s) => s.status === "CLOSED");
            return (
              <TableWrap>
                <table className="tbl">
                  <thead><tr><th>받는 분</th><th>구분</th><th className="num">수익 합계</th><th className="num">이월</th><th className="num">원천징수</th><th className="num">부가세</th><th className="num">지급액</th><th>상태</th><th>지급일</th><th className="text-right">처리</th></tr></thead>
                  <tbody>
                    {d.map((s) => (
                      <tr key={s.id} aria-selected={s.id === sel} className={cx("cursor-pointer", s.id === sel && "outline outline-1 -outline-offset-1 outline-ink")} onClick={() => setSel(s.id)}>
                        <td><button type="button" className="font-semibold hover:underline" onClick={() => setSel(s.id)}>{s.payee}</button></td>
                        <td>{s.payeeKind === "BUSINESS" ? "사업자" : "개인"}</td>
                        <td className="num">{won(s.gross)}</td>
                        <td className="num text-muted">{won(s.carriedOver)}</td>
                        <td className="num">{s.payeeKind === "INDIVIDUAL" ? `−${won(s.withholdingTax)}` : "–"}</td>
                        <td className="num">{s.payeeKind === "BUSINESS" ? won(s.vat) : "–"}</td>
                        <td className="num font-semibold">{won(s.payable)}</td>
                        <td><Badge tone={tone[s.status]}>{statementStatusLabel[s.status]}</Badge></td>
                        <td className="whitespace-nowrap text-muted">{dateLabel(s.payoutDate)}</td>
                        <td className="text-right">
                          {s.status === "CLOSED" ? <Button size="sm" variant="dark" onClick={(e) => { e.stopPropagation(); setError(undefined); setPaying(s); }}>지급 완료</Button> : <span className="text-[12px] text-muted">–</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td colSpan={2}>합계 {d.length}건 · 지급 대기 {unpaid.length}건</td>
                      <td className="num">{won(t.gross)}</td><td />
                      <td className="num">−{won(t.wh)}</td>
                      <td className="num">{won(t.vat)}</td>
                      <td className="num">{won(t.payable)}</td>
                      <td colSpan={3} />
                    </tr>
                  </tfoot>
                </table>
              </TableWrap>
            );
          }}
        </Async>
      </Card>
      </SplitLayout>

      <ConfirmDialog open={closing} title={`${monthLabel(month)}을 마감할까요?`} confirmLabel="마감" danger busy={busy} error={closing ? error : undefined}
        onConfirm={close} onClose={() => setClosing(false)}
        effects={[
          "이 달의 모든 수익을 모아 받는 분마다 정산서를 확정해요.",
          "마감한 뒤에는 이 달 금액이 바뀌지 않아요. 환불은 다음 달 조정으로 들어가요.",
          `최소 지급액에 못 미치는 정산서는 다음 달로 넘어가요.`,
          "받는 분에게 '정산서 확정' 알림이 가요.",
        ]}>
        <p>되돌릴 수 없어요.</p>
      </ConfirmDialog>
      <ConfirmDialog open={!!paying} title="지급 완료로 표시할까요?" confirmLabel="지급 완료" busy={busy} error={paying ? error : undefined}
        onConfirm={pay} onClose={() => setPaying(undefined)}
        effects={["정산서가 '지급 완료'로 바뀌어요.", "원장에 지급 분개가 남아요.", "받는 분에게 '지급 완료' 알림이 가요."]}>
        <p><b>{paying?.payee}</b> · {paying && won(paying.payable)}</p>
        <p className="text-muted">실제 이체가 끝난 뒤에 눌러 주세요. 되돌릴 수 없어요.</p>
      </ConfirmDialog>
    </>
  );
}

function Detail({ row, onPay }: { row?: Row; onPay: (r: Row) => void }) {
  if (!row) {
    return (
      <div className="rounded-[18px] border border-dashed border-line p-6 text-center text-[13px] text-muted">
        표에서 받는 분을 고르면 정산서 내역이 여기에 보여요.
      </div>
    );
  }
  return (
    <Card title={row.payee} desc={`${monthLabel(row.month)} · ${row.payeeKind === "BUSINESS" ? "사업자" : "개인"}`} actions={<Badge tone={tone[row.status]}>{statementStatusLabel[row.status]}</Badge>}>
      <ul className="space-y-2 text-[13px]">
        {row.lines.length === 0 && <li className="text-muted">수익 내역이 없어요</li>}
        {row.lines.map((l, i) => (
          <li key={i} className="flex justify-between gap-3">
            <span className="min-w-0"><span className="font-semibold">{streamName(l.stream)}</span>{l.description && <span className="block text-[12px] text-muted">{l.description}</span>}</span>
            <span className="shrink-0 tabular-nums">{won(l.amount)}</span>
          </li>
        ))}
      </ul>
      <dl className="mt-4 grid grid-cols-[1fr_auto] gap-y-1.5 border-t border-line pt-3 text-[13px]">
        <dt className="text-muted">수익 합계</dt><dd className="text-right tabular-nums">{won(row.gross)}</dd>
        <dt className="text-muted">이월</dt><dd className="text-right tabular-nums">{won(row.carriedOver)}</dd>
        <dt className="text-muted">조정</dt><dd className="text-right tabular-nums">{won(row.adjustments)}</dd>
        {row.payeeKind === "INDIVIDUAL"
          ? <><dt className="text-muted">원천징수</dt><dd className="text-right tabular-nums">−{won(row.withholdingTax)}</dd></>
          : <><dt className="text-muted">부가세</dt><dd className="text-right tabular-nums">{won(row.vat)}</dd></>}
        <dt className="pt-1 font-bold">지급액</dt><dd className="pt-1 text-right text-[16px] font-extrabold tabular-nums">{won(row.payable)}</dd>
        <dt className="text-muted">지급일</dt><dd className="text-right">{dateLabel(row.payoutDate)}</dd>
      </dl>
      {row.status === "CLOSED" && <Button variant="dark" size="lg" className="mt-4 w-full" onClick={() => onPay(row)}>지급 완료로 표시</Button>}
    </Card>
  );
}

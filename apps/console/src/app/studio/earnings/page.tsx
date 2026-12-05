"use client";
import { useEffect, useState } from "react";
import type { Statement } from "@sotdam/shared";
import { Sparkline } from "@/components/charts";
import { Async, Badge, Button, Card, Empty, PageHeader, ResultCard, SplitLayout, TableWrap, type Tone } from "@/components/ui";
import { api } from "@/lib/api";
import { dateLabel, DEFAULT_RATES, monthLabel, pct, statementStatusLabel, STUDIO_STREAMS, streamColor, streamHow, streamName, won } from "@/lib/format";
import { useStudio } from "@/lib/studio";
import { useLoad } from "@/lib/useLoad";

const statusTone: Record<Statement["status"], Tone> = { OPEN: "neutral", CLOSED: "saffron", PAID: "olive", CARRIED: "sage" };

export default function EarningsPage() {
  const { kind } = useStudio();
  const list = useLoad(() => api.studio.statements(), []);
  const [selected, setSelected] = useState<number>();

  useEffect(() => {
    if (list.data?.length && selected === undefined) {
      setSelected([...list.data].sort((a, b) => b.month.localeCompare(a.month))[0].id);
    }
  }, [list.data, selected]);

  return (
    <>
      <PageHeader
        title="수익·정산"
        desc={`매달 말일에 마감하고 다음 달 ${DEFAULT_RATES.payoutDay}일에 지급해요. ${won(DEFAULT_RATES.minPayout)} 미만이면 다음 달로 이월돼요.`}
      />
      <Async
        state={list}
        empty={(d) => (d.length === 0 ? <><Empty title="아직 정산서가 없어요" desc="첫 달 마감이 끝나면 정산서가 만들어져요." /><div className="mt-6"><HowItWorks kind={kind} /></div></> : null)}
      >
        {(d) => {
          const rows = [...d].sort((a, b) => b.month.localeCompare(a.month));
          const current = rows.find((r) => r.id === selected) ?? rows[0];
          const trend = [...rows].reverse().map((r) => r.payable);
          return (
            <SplitLayout asideLabel="정산서 자세히" aside={<StatementDetail s={current} kind={kind} />}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[15px] font-bold">월별 정산서 {rows.length}개</h2>
                {trend.length >= 2 && <Sparkline values={trend} label={`최근 ${trend.length}개월 지급액 추이`} />}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {rows.map((r) => (
                  <ResultCard
                    key={r.id}
                    title={`${monthLabel(r.month)} 정산서`}
                    summary={`지급액 ${won(r.payable)} · 수익 합계 ${won(r.gross)}`}
                    badge={<Badge tone={statusTone[r.status]}>{statementStatusLabel[r.status]}</Badge>}
                    selected={r.id === current.id}
                    onSelect={() => setSelected(r.id)}
                    actions={<Button size="sm" variant={r.id === current.id ? "dark" : "outline"} className="min-h-12" onClick={() => setSelected(r.id)}>{r.id === current.id ? "보는 중" : "자세히 보기"}</Button>}
                  >
                    <p className="text-[12px] text-muted">지급일 {r.payoutDate ? dateLabel(r.payoutDate) : r.status === "CARRIED" ? "다음 달로 이월" : "마감 후 확정"}</p>
                  </ResultCard>
                ))}
              </div>
              <HowItWorks kind={kind} />
            </SplitLayout>
          );
        }}
      </Async>
    </>
  );
}

function StatementDetail({ s, kind }: { s: Statement; kind: "INDIVIDUAL" | "BUSINESS" }) {
  return (
    <Card title={`${monthLabel(s.month)} 정산서`} actions={<Badge tone={statusTone[s.status]}>{statementStatusLabel[s.status]}</Badge>} pad={false}>
      <TableWrap>
        <table className="tbl">
          <thead><tr><th>수익원</th><th>내용</th><th className="num">금액</th></tr></thead>
          <tbody>
            {s.lines.length === 0 && <tr><td colSpan={3} className="text-center text-muted">수익 내역이 없어요</td></tr>}
            {s.lines.map((l, i) => (
              <tr key={i}>
                <td className="whitespace-nowrap">
                  <span className="mr-2 inline-block size-2.5 rounded-[3px] align-middle" style={{ background: streamColor(l.stream, i) }} aria-hidden />
                  {streamName(l.stream)}
                </td>
                <td className="text-muted">{l.description}</td>
                <td className="num">{won(l.amount)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr><td colSpan={2}>수익 합계</td><td className="num">{won(s.gross)}</td></tr>
          </tfoot>
        </table>
      </TableWrap>
      <dl className="grid gap-y-2 p-4 text-[14px] sm:grid-cols-[1fr_auto]">
        <dt className="text-muted">지난달 이월</dt><dd className="text-right tabular-nums">{won(s.carriedOver)}</dd>
        <dt className="text-muted">조정(환불 회수 등)</dt><dd className="text-right tabular-nums">{won(s.adjustments)}</dd>
        {kind === "INDIVIDUAL" ? (
          <>
            <dt className="text-muted">원천징수 {pct(DEFAULT_RATES.withholdingRate)} (소득세 3% + 지방소득세 0.3%)</dt>
            <dd className="text-right tabular-nums">−{won(s.withholdingTax)}</dd>
          </>
        ) : (
          <>
            <dt className="text-muted">부가세(별도 세금계산서 발행)</dt>
            <dd className="text-right tabular-nums">{won(s.vat)}</dd>
          </>
        )}
        <dt className="border-t border-line pt-2 font-bold">지급액</dt>
        <dd className="border-t border-line pt-2 text-right text-[18px] font-extrabold tabular-nums">{won(s.payable)}</dd>
        <dt className="text-muted">지급일</dt><dd className="text-right">{s.payoutDate ? dateLabel(s.payoutDate) : s.status === "CARRIED" ? "다음 달로 이월" : "마감 후 확정"}</dd>
      </dl>
      {kind === "BUSINESS" && (
        <p className="border-t border-line px-4 py-3 text-[12px] leading-relaxed text-muted">
          사업자는 원천징수 대신 정산 금액에 대한 세금계산서를 발행해 주세요. 세금계산서가 확인되어야 지급돼요.
        </p>
      )}
      {s.status === "CARRIED" && (
        <p className="border-t border-line px-4 py-3 text-[12px] text-muted">지급액이 최소 지급액 {won(DEFAULT_RATES.minPayout)} 미만이라 다음 달 정산에 더해져요.</p>
      )}
    </Card>
  );
}

function HowItWorks({ kind }: { kind: "INDIVIDUAL" | "BUSINESS" }) {
  const streams = kind === "BUSINESS" ? STUDIO_STREAMS : STUDIO_STREAMS.filter((s) => s !== "COMMERCE_SALE" && s !== "BOOKING_SALE");
  return (
    <Card title="수익은 이렇게 계산돼요" desc="기본 정책 기준 안내예요. 실제 정산은 그 달의 운영 정책 값으로 계산돼요.">
      <ul className="space-y-3">
        {streams.map((s, i) => (
          <li key={s}>
            <p className="flex items-center gap-2 text-[14px] font-bold">
              <span className="size-2.5 rounded-[3px]" style={{ background: streamColor(s, i) }} aria-hidden />{streamName(s)}
            </p>
            <p className="mt-0.5 text-[13px] leading-relaxed text-muted">{streamHow[s]}</p>
          </li>
        ))}
      </ul>
      <div className="mt-4 rounded-[12px] border border-line p-3 text-[12px] leading-relaxed text-muted">
        <b className="text-ink">지급 규칙</b> · 매달 마감 후 {DEFAULT_RATES.payoutDay}일 지급 · 최소 {won(DEFAULT_RATES.minPayout)} (미만은 이월) ·
        개인은 {pct(DEFAULT_RATES.withholdingRate)} 원천징수 · 사업자는 세금계산서 발행
      </div>
    </Card>
  );
}

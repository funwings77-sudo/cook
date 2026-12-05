"use client";
import { useState } from "react";
import { Async, Badge, Card, Empty, MonthPicker, PageHeader, Pager, TableWrap } from "@/components/ui";
import { api } from "@/lib/api";
import { dateTimeLabel, monthLabel, thisMonth, won } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";

const ACCOUNT: Record<string, string> = {
  CASH: "현금",
  PLATFORM_REVENUE: "플랫폼 매출",
  CREATOR_PAYABLE: "크리에이터 미지급금",
  SELLER_PAYABLE: "판매자 미지급금",
  CHANNEL_FEE: "채널 수수료",
  VAT_PAYABLE: "부가세 예수금",
  WITHHOLDING_PAYABLE: "원천세 예수금",
  REFUND: "환불",
};
function accountName(a: string) {
  const [base, sub] = a.split(":");
  return { name: ACCOUNT[base] ?? base, sub };
}

export default function LedgerPage() {
  const [month, setMonth] = useState(thisMonth());
  const [page, setPage] = useState(0);
  const ledger = useLoad(() => api.master.ledger({ month, page }), [month, page]);

  return (
    <>
      <PageHeader
        title="원장"
        desc="모든 돈의 움직임을 복식부기로 기록해요. 한 거래(참조)의 차변 합계와 대변 합계는 항상 같아야 해요."
        actions={<MonthPicker value={month} onChange={(m) => { setMonth(m); setPage(0); }} max={thisMonth()} />}
      />
      <Card pad={false}>
        <div className="p-3">
          <Async state={ledger} rows={10} empty={(d) => (d.items.length === 0 ? <Empty title={`${monthLabel(month)} 원장 기록이 없어요`} /> : null)}>
            {(d) => {
              const debit = d.items.reduce((a, e) => a + e.debit, 0);
              const credit = d.items.reduce((a, e) => a + e.credit, 0);
              const balanced = debit === credit;
              return (
                <>
                  <div className="mb-3 flex flex-wrap items-center gap-2 text-[13px]">
                    {balanced
                      ? <Badge tone="sage">이 페이지 차변·대변 일치</Badge>
                      : <Badge tone="saffron">이 페이지 차이 {won(Math.abs(debit - credit))}</Badge>}
                    {!balanced && <span className="text-muted">페이지 경계에서 한 거래가 나뉘면 차이가 보일 수 있어요. 참조 번호로 확인해 주세요.</span>}
                  </div>
                  <TableWrap>
                    <table className="tbl">
                      <thead><tr><th>일시</th><th>계정</th><th className="num">차변</th><th className="num">대변</th><th>참조</th><th>메모</th></tr></thead>
                      <tbody>
                        {d.items.map((e) => {
                          const acc = accountName(e.account);
                          return (
                            <tr key={e.id}>
                              <td className="whitespace-nowrap text-muted">{dateTimeLabel(e.at)}</td>
                              <td className="whitespace-nowrap"><span className="font-semibold">{acc.name}</span>{acc.sub && <span className="ml-1 text-[12px] text-muted">#{acc.sub}</span>}<div className="text-[11px] text-muted">{e.account}</div></td>
                              <td className="num">{e.debit ? won(e.debit) : ""}</td>
                              <td className="num">{e.credit ? won(e.credit) : ""}</td>
                              <td className="whitespace-nowrap font-mono text-[12px]">{e.ref}</td>
                              <td className="text-muted">{e.memo}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot>
                        <tr><td colSpan={2}>이 페이지 합계</td><td className="num">{won(debit)}</td><td className="num">{won(credit)}</td><td colSpan={2}>{balanced ? "일치" : `차이 ${won(Math.abs(debit - credit))}`}</td></tr>
                      </tfoot>
                    </table>
                  </TableWrap>
                  <Pager page={d.page} size={d.size} total={d.total} onPage={setPage} />
                </>
              );
            }}
          </Async>
        </div>
      </Card>
    </>
  );
}

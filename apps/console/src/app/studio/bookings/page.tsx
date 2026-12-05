"use client";
import { BusinessOnly } from "@/components/business-only";
import { Async, Badge, Card, Empty, PageHeader, TableWrap } from "@/components/ui";
import { api } from "@/lib/api";
import { DEFAULT_RATES, dateTimeLabel, pct, won } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";

const STATUS: Record<string, string> = { CONFIRMED: "확정", PAID: "결제 완료", CANCELED: "취소", COMPLETED: "방문 완료", NO_SHOW: "노쇼", PENDING: "대기" };

export default function BookingsPage() {
  return <BusinessOnly><Bookings /></BusinessOnly>;
}

function Bookings() {
  const list = useLoad(() => api.studio.bookings(), []);
  return (
    <>
      <PageHeader title="예약" desc={`체험 예약 금액에서 예약 수수료 ${pct(DEFAULT_RATES.bookingCommissionRate)}를 뺀 금액이 정산돼요.`} />
      <Card pad={false}>
        <Async state={list} empty={(d) => (d.length === 0 ? <div className="p-4"><Empty title="아직 예약이 없어요" /></div> : null)}>
          {(d) => {
            const rows = [...d].sort((a, b) => a.startsAt.localeCompare(b.startsAt));
            const sum = rows.reduce((a, b) => ({ amount: a.amount + b.amountKrw, commission: a.commission + b.commissionKrw, net: a.net + b.hostNetKrw, people: a.people + b.people }), { amount: 0, commission: 0, net: 0, people: 0 });
            return (
              <TableWrap>
                <table className="tbl">
                  <thead><tr><th>체험</th><th>일시</th><th className="num">인원</th><th>상태</th><th className="num">결제 금액</th><th className="num">수수료</th><th className="num">호스트 정산</th></tr></thead>
                  <tbody>
                    {rows.map((b) => (
                      <tr key={b.id}>
                        <td className="font-semibold">{b.experience}</td>
                        <td className="whitespace-nowrap">{dateTimeLabel(b.startsAt)}</td>
                        <td className="num">{b.people}명</td>
                        <td><Badge>{STATUS[b.status] ?? b.status}</Badge></td>
                        <td className="num">{won(b.amountKrw)}</td>
                        <td className="num text-muted">−{won(b.commissionKrw)}</td>
                        <td className="num font-semibold">{won(b.hostNetKrw)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot><tr><td colSpan={2}>합계 {rows.length}건</td><td className="num">{sum.people}명</td><td /><td className="num">{won(sum.amount)}</td><td className="num">−{won(sum.commission)}</td><td className="num">{won(sum.net)}</td></tr></tfoot>
                </table>
              </TableWrap>
            );
          }}
        </Async>
      </Card>
    </>
  );
}

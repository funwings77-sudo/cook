"use client";
import { BusinessOnly } from "@/components/business-only";
import { Async, Badge, Card, Empty, PageHeader, TableWrap } from "@/components/ui";
import { api } from "@/lib/api";
import { dateTimeLabel, won } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";

const STATUS: Record<string, string> = { PAID: "결제 완료", SHIPPED: "배송 중", DELIVERED: "배송 완료", CANCELED: "취소", REFUNDED: "환불", PENDING: "결제 대기" };

export default function OrdersPage() {
  return <BusinessOnly><Orders /></BusinessOnly>;
}

function Orders() {
  const list = useLoad(() => api.studio.orders(), []);
  return (
    <>
      <PageHeader title="주문" desc="판매 금액에서 카테고리별 수수료를 뺀 판매자 정산액이 월 정산에 들어가요." />
      <Card pad={false}>
        <Async state={list} empty={(d) => (d.length === 0 ? <div className="p-4"><Empty title="아직 주문이 없어요" /></div> : null)}>
          {(d) => {
            const sum = d.reduce((a, o) => ({ amount: a.amount + o.amountKrw, commission: a.commission + o.commissionKrw, net: a.net + o.sellerNetKrw }), { amount: 0, commission: 0, net: 0 });
            return (
              <TableWrap>
                <table className="tbl">
                  <thead><tr><th>주문</th><th>일시</th><th>상품</th><th>상태</th><th className="num">결제 금액</th><th className="num">수수료</th><th className="num">판매자 정산</th></tr></thead>
                  <tbody>
                    {d.map((o) => (
                      <tr key={o.id}>
                        <td className="tabular-nums text-muted">#{o.id}</td>
                        <td className="whitespace-nowrap">{dateTimeLabel(o.createdAt)}</td>
                        <td className="max-w-[280px] truncate" title={o.items}>{o.items}</td>
                        <td><Badge>{STATUS[o.status] ?? o.status}</Badge></td>
                        <td className="num">{won(o.amountKrw)}</td>
                        <td className="num text-muted">−{won(o.commissionKrw)}</td>
                        <td className="num font-semibold">{won(o.sellerNetKrw)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot><tr><td colSpan={4}>합계 {d.length}건</td><td className="num">{won(sum.amount)}</td><td className="num">−{won(sum.commission)}</td><td className="num">{won(sum.net)}</td></tr></tfoot>
                </table>
              </TableWrap>
            );
          }}
        </Async>
      </Card>
    </>
  );
}

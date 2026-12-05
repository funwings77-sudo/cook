"use client";
import Link from "next/link";
import { useState } from "react";
import { Bar, PairBar } from "@/components/charts";
import { Async, Card, Empty, MonthPicker, PageHeader, Stat, TableWrap } from "@/components/ui";
import { api } from "@/lib/api";
import { monthLabel, num, pct, planLabel, streamName, thisMonth, won } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";

export default function MasterDashboardPage() {
  const [month, setMonth] = useState(thisMonth());
  const dash = useLoad(() => api.master.dashboard(month), [month]);

  return (
    <>
      <PageHeader title="대시보드" desc="거래액에서 플랫폼에 남는 돈과 크리에이터에게 가는 돈을 함께 봐요." actions={<MonthPicker value={month} onChange={setMonth} max={thisMonth()} />} />
      <Async state={dash} rows={6}>
        {(d) => {
          const take = d.gmv > 0 ? d.netRevenue / d.gmv : NaN;
          const streams = [...d.byStream].sort((a, b) => b.gross - a.gross);
          const max = Math.max(1, ...streams.map((s) => s.gross));
          const totals = streams.reduce((a, s) => ({ gross: a.gross + s.gross, net: a.net + s.platformNet }), { gross: 0, net: 0 });
          const subs = [...d.subscribers].sort((a, b) => b.count - a.count);
          const subMax = Math.max(1, ...subs.map((s) => s.count));
          const subTotal = subs.filter((s) => s.plan !== "FREE").reduce((a, s) => a + s.count, 0);
          return (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Stat tone="olive" label={`${monthLabel(d.month)} 총 거래액(GMV)`} value={won(d.gmv)} sub="부가세 포함" />
                <Stat label="플랫폼 순매출" value={won(d.netRevenue)} />
                <Stat label="크리에이터 지급" value={won(d.creatorPayouts)} />
                <Stat label="테이크레이트" value={pct(take)} sub="순매출 ÷ 거래액" />
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <PendingLink href="/master/moderation" label="검수 대기 레시피" count={d.pendingModeration} />
                <PendingLink href="/master/campaigns" label="심사 대기 광고" count={d.pendingCampaigns} />
                <PendingLink href="/master/settlements" label="지급 대기 정산" count={d.pendingPayouts} />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <NavLink href="/master/reports" label="신고 처리" desc="열린 신고를 보고 기각하거나 대상을 숨겨요." />
                <NavLink href="/master/b2b" label="B2B 현황" desc="채용·팀 이용권·데이터 API 매출과 사용량." />
              </div>

              <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
                <Card title="수익원별 거래액과 플랫폼 순수익" pad={false}
                  actions={<span className="flex items-center gap-3 text-[12px] text-muted">
                    <span className="flex items-center gap-1"><span className="size-2.5 rounded-[3px] bg-[#cfc8b8]" />거래액</span>
                    <span className="flex items-center gap-1"><span className="size-2.5 rounded-[3px] bg-olive" />플랫폼 순수익</span>
                  </span>}>
                  {streams.length === 0 ? <div className="p-4"><Empty title="이 달 거래가 없어요" /></div> : (
                    <TableWrap>
                      <table className="tbl">
                        <thead><tr><th>수익원</th><th className="w-[34%]">비교</th><th className="num">거래액</th><th className="num">플랫폼 순수익</th><th className="num">비율</th></tr></thead>
                        <tbody>
                          {streams.map((s) => (
                            <tr key={s.stream}>
                              <td className="whitespace-nowrap font-semibold">{streamName(s.stream)}</td>
                              <td><PairBar a={s.gross} b={s.platformNet} max={max} aLabel={`${streamName(s.stream)} 거래액`} bLabel="플랫폼 순수익" /></td>
                              <td className="num">{won(s.gross)}</td>
                              <td className="num">{won(s.platformNet)}</td>
                              <td className="num text-muted">{s.gross > 0 ? pct(s.platformNet / s.gross) : "–"}</td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot><tr><td>합계</td><td /><td className="num">{won(totals.gross)}</td><td className="num">{won(totals.net)}</td><td className="num">{totals.gross > 0 ? pct(totals.net / totals.gross) : "–"}</td></tr></tfoot>
                      </table>
                    </TableWrap>
                  )}
                </Card>

                <div className="space-y-4">
                  <Card title="구독자" desc={`유료 ${num(subTotal)}명`}>
                    {subs.length === 0 ? <Empty title="구독 데이터가 없어요" /> : (
                      <ul className="space-y-3">
                        {subs.map((s) => (
                          <li key={s.plan}>
                            <div className="mb-1 flex justify-between text-[13px]"><span className="font-semibold">{planLabel[s.plan] ?? s.plan}</span><span className="tabular-nums">{num(s.count)}명</span></div>
                            <Bar value={s.count} max={subMax} color={s.plan === "FREE" ? "#cfc8b8" : "#1f3a2e"} label={`${planLabel[s.plan] ?? s.plan} ${num(s.count)}명`} />
                          </li>
                        ))}
                      </ul>
                    )}
                  </Card>
                  <Stat label="월간 활성 사용자(MAU)" value={num(d.mau)} sub={d.mau > 0 ? `유료 전환 ${pct(subTotal / d.mau)}` : undefined} />
                </div>
              </div>
            </div>
          );
        }}
      </Async>
    </>
  );
}

function PendingLink({ href, label, count }: { href: string; label: string; count: number }) {
  return (
    <Link href={href} className="group flex items-center justify-between rounded-[16px] border border-line bg-white p-4 hover:border-ink">
      <span>
        <span className="block text-[12px] font-semibold text-muted">{label}</span>
        <span className="mt-1 block text-[22px] font-extrabold tabular-nums">{num(count)}건</span>
      </span>
      <span className={`flex size-9 items-center justify-center rounded-full ${count > 0 ? "bg-ink text-white" : "bg-stone text-muted"} group-hover:translate-x-0.5 transition`} aria-hidden>→</span>
    </Link>
  );
}

function NavLink({ href, label, desc }: { href: string; label: string; desc: string }) {
  return (
    <Link href={href} className="group flex min-h-12 items-center justify-between rounded-[16px] border border-line bg-white p-4 hover:border-ink">
      <span>
        <span className="block text-[15px] font-bold">{label}</span>
        <span className="mt-0.5 block text-[13px] text-muted">{desc}</span>
      </span>
      <span className="flex size-9 items-center justify-center rounded-full bg-stone text-muted transition group-hover:translate-x-0.5" aria-hidden>→</span>
    </Link>
  );
}

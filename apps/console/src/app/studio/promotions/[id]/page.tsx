"use client";
import { useParams } from "next/navigation";
import { useState } from "react";
import { BusinessOnly } from "@/components/business-only";
import { DailyBars, Funnel } from "@/components/charts";
import { Async, Card, Empty, LinkButton, Notice, PageHeader, Stat, TableWrap } from "@/components/ui";
import { Tabs } from "@/components/v4";
import { api } from "@/lib/api";
import { dayLabel, num, won } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";
import { PROMO_FEE_RATE } from "@/lib/v4";

type Metric = "claims" | "redemptions" | "salesKrw";
const METRIC: Record<Metric, string> = { claims: "받기", redemptions: "사용", salesKrw: "매출" };

export default function PromotionReportPage() {
  return <BusinessOnly><Report /></BusinessOnly>;
}

function Report() {
  const { id } = useParams<{ id: string }>();
  const pid = Number(id);
  const report = useLoad(() => api.studio.promotionReport(pid), [pid]);
  const promos = useLoad(() => api.studio.promotions(), []);
  const promo = promos.data?.find((p) => p.id === pid);
  const [metric, setMetric] = useState<Metric>("redemptions");
  const [view, setView] = useState<"chart" | "table">("chart");

  return (
    <>
      <PageHeader
        title={promo ? `쿠폰 성과 · ${promo.title}` : "쿠폰 성과"}
        desc="쿠폰을 본 사람이 받고, 쓰고, 얼마나 샀는지 이어서 봐요."
        actions={<LinkButton href="/studio/promotions" className="min-h-12">목록</LinkButton>}
      />
      <Async state={report} rows={6}>
        {(r) => {
          const fmt = (n: number) => (metric === "salesKrw" ? won(n) : num(n));
          return (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Stat tone="olive" label="ROAS(비용 대비 매출)" value={r.roas == null ? "–" : `${Math.round(r.roas * 100).toLocaleString("ko-KR")}%`}
                  sub={r.roas == null ? "아직 쓰인 쿠폰이 없어요" : `매출 ÷ (할인 + 수수료)`} />
                <Stat label="쿠폰 매출" value={won(r.salesKrw)} sub={`사용 ${num(r.redemptions)}건`} />
                <Stat label="할인해 준 금액" value={won(r.discountKrw)} />
                <Stat label="성과 수수료" value={won(r.feeKrw)} sub={`사용된 주문 금액의 ${Math.round(PROMO_FEE_RATE * 100)}% · 정산에서 빠짐`} />
              </div>
              <div className="grid gap-4 xl:grid-cols-[1fr_1.4fr]">
                <Card title="깔때기" desc="노출 → 받기 → 사용">
                  <Funnel steps={[
                    { label: "노출", value: r.impressions },
                    { label: "받기", value: r.claims },
                    { label: "사용(구매)", value: r.redemptions },
                  ]} />
                </Card>
                <Card title="날짜별" actions={<Tabs label="보기 방식" value={view} onChange={setView} items={[{ value: "chart", label: "그래프" }, { value: "table", label: "표" }]} />}>
                  {r.daily.length === 0 ? <Empty title="아직 집계된 날이 없어요" desc="쿠폰이 시작되면 하루 단위로 쌓여요." /> : view === "chart" ? (
                    <>
                      <Tabs label="지표" value={metric} onChange={setMetric} items={(Object.keys(METRIC) as Metric[]).map((m) => ({ value: m, label: METRIC[m] }))} />
                      <DailyBars label={`날짜별 ${METRIC[metric]}`} data={r.daily.map((d) => ({ date: d.date, value: d[metric] }))} format={fmt} />
                    </>
                  ) : (
                    <TableWrap>
                      <table className="tbl">
                        <thead><tr><th>날짜</th><th className="num">받기</th><th className="num">사용</th><th className="num">매출</th></tr></thead>
                        <tbody>
                          {r.daily.map((d) => (
                            <tr key={d.date}><td>{dayLabel(d.date)}</td><td className="num">{num(d.claims)}</td><td className="num">{num(d.redemptions)}</td><td className="num">{won(d.salesKrw)}</td></tr>
                          ))}
                        </tbody>
                        <tfoot><tr><td>합계</td><td className="num">{num(r.claims)}</td><td className="num">{num(r.redemptions)}</td><td className="num">{won(r.salesKrw)}</td></tr></tfoot>
                      </table>
                    </TableWrap>
                  )}
                </Card>
              </div>
              <Notice tone="neutral" title="이렇게 셉니다">
                노출은 쿠폰이 화면에 보인 수, 받기는 쿠폰을 받은 사람 수, 사용은 그 쿠폰으로 결제가 끝난 주문 수예요. 개인을 알아볼 수 있는 정보는 리포트에 담지 않아요.
              </Notice>
            </div>
          );
        }}
      </Async>
    </>
  );
}

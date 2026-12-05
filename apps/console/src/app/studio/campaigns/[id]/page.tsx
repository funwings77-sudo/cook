"use client";
import { useParams } from "next/navigation";
import { useState } from "react";
import { BusinessOnly } from "@/components/business-only";
import { DailyBars, Funnel } from "@/components/charts";
import { Async, Card, Empty, LinkButton, Notice, PageHeader, Stat, TableWrap } from "@/components/ui";
import { api } from "@/lib/api";
import { dayLabel, num, pct, won } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";

type Metric = "impressions" | "clicks" | "cooks" | "orders" | "orderRevenueKrw";
const METRIC: Record<Metric, string> = { impressions: "노출", clicks: "클릭", cooks: "요리", orders: "구매", orderRevenueKrw: "구매 매출" };

export default function CampaignReportPage() {
  return <BusinessOnly><Report /></BusinessOnly>;
}

function Report() {
  const { id } = useParams<{ id: string }>();
  const cid = Number(id);
  const report = useLoad(() => api.studio.campaignReport(cid), [cid]);
  const [metric, setMetric] = useState<Metric>("clicks");
  const [view, setView] = useState<"chart" | "table">("chart");

  return (
    <>
      <PageHeader title={report.data ? `성과 · ${report.data.name}` : "캠페인 성과"} desc="광고를 본 사람이 클릭하고, 요리하고, 상품을 샀는지까지 이어서 봐요." actions={<LinkButton href="/studio/campaigns">목록</LinkButton>} />
      <Async state={report} rows={6}>
        {(r) => {
          const t = r.totals;
          const fmt = (n: number) => (metric === "orderRevenueKrw" ? won(n) : `${num(n)}`);
          return (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Stat tone="olive" label="ROAS(광고비 대비 매출)" value={r.rates.roas == null ? "–" : `${Math.round(r.rates.roas * 100).toLocaleString("ko-KR")}%`} sub={r.rates.roas == null ? "집행액이 아직 없어요" : `매출 ${won(t.orderRevenueKrw)} ÷ 집행 ${won(t.spentKrw)}`} />
                <Stat label="집행액" value={won(t.spentKrw)} />
                <Stat label="CTR(클릭률)" value={pct(r.rates.ctr, 2)} sub="클릭 ÷ 노출" />
                <Stat label="저장" value={num(t.saves)} sub="광고 레시피를 저장한 수" />
              </div>
              <div className="grid gap-4 xl:grid-cols-[1fr_1.4fr]">
                <Card title="깔때기" desc="노출 → 클릭 → 요리 → 구매">
                  <Funnel steps={[
                    { label: "노출", value: t.impressions },
                    { label: "클릭", value: t.clicks },
                    { label: "요리", value: t.cooks },
                    { label: "구매", value: t.orders },
                  ]} />
                  <p className="help mt-3">요리율 {pct(r.rates.cookRate)} · 구매율 {pct(r.rates.purchaseRate)} (둘 다 클릭 기준)</p>
                </Card>
                <Card title="날짜별" actions={
                  <div className="flex gap-1" role="tablist" aria-label="보기 방식">
                    {(["chart", "table"] as const).map((v) => (
                      <button key={v} type="button" role="tab" aria-selected={view === v} onClick={() => setView(v)}
                        className={`min-h-9 rounded-full px-3 text-[13px] font-semibold ${view === v ? "bg-ink text-white" : "hover:bg-stone"}`}>{v === "chart" ? "그래프" : "표"}</button>
                    ))}
                  </div>
                }>
                  {r.daily.length === 0 ? <Empty title="아직 집계된 날이 없어요" desc="집행이 시작되면 하루 단위로 쌓여요." /> : view === "chart" ? (
                    <>
                      <div className="mb-3 flex flex-wrap gap-1.5" role="radiogroup" aria-label="지표">
                        {(Object.keys(METRIC) as Metric[]).map((m) => (
                          <button key={m} type="button" role="radio" aria-checked={metric === m} onClick={() => setMetric(m)}
                            className={`min-h-9 rounded-full border px-3 text-[13px] font-semibold ${metric === m ? "border-ink bg-ink text-white" : "border-line bg-white"}`}>{METRIC[m]}</button>
                        ))}
                      </div>
                      <DailyBars label={`날짜별 ${METRIC[metric]}`} data={r.daily.map((d) => ({ date: d.date, value: d[metric] }))} format={fmt} />
                    </>
                  ) : (
                    <TableWrap>
                      <table className="tbl">
                        <thead><tr><th>날짜</th><th className="num">노출</th><th className="num">클릭</th><th className="num">요리</th><th className="num">구매</th><th className="num">구매 매출</th></tr></thead>
                        <tbody>
                          {r.daily.map((d) => (
                            <tr key={d.date}><td>{dayLabel(d.date)}</td><td className="num">{num(d.impressions)}</td><td className="num">{num(d.clicks)}</td><td className="num">{num(d.cooks)}</td><td className="num">{num(d.orders)}</td><td className="num">{won(d.orderRevenueKrw)}</td></tr>
                          ))}
                        </tbody>
                        <tfoot><tr><td>합계</td><td className="num">{num(t.impressions)}</td><td className="num">{num(t.clicks)}</td><td className="num">{num(t.cooks)}</td><td className="num">{num(t.orders)}</td><td className="num">{won(t.orderRevenueKrw)}</td></tr></tfoot>
                      </table>
                    </TableWrap>
                  )}
                </Card>
              </div>
              <Notice tone="neutral" title={`성과 인정 기간: 클릭 후 ${r.attributionWindowDays}일`}>
                광고를 클릭한 같은 사용자가 {r.attributionWindowDays}일 안에 광고한 상품을 사면 &apos;구매&apos;로 셉니다. 개인을 알아볼 수 있는 정보는 리포트에 담지 않아요. 요리는 광고 레시피로 요리 모드를 끝낸 수예요.
              </Notice>
            </div>
          );
        }}
      </Async>
    </>
  );
}

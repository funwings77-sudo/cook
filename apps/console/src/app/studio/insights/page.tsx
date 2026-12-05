"use client";
import { useState } from "react";
import { BusinessOnly } from "@/components/business-only";
import { Funnel, StackedBar } from "@/components/charts";
import { Async, Badge, Card, Field, Notice, PageHeader, Stat, TableWrap } from "@/components/ui";
import { api } from "@/lib/api";
import { pct, won } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";
import { channelColor, channelLabel, TIER_GOLD_KRW, TIER_ROYAL_KRW, tierLabel, tierRule, tierTone } from "@/lib/v4";

export default function InsightsPage() {
  return <BusinessOnly><Insights /></BusinessOnly>;
}

function Insights() {
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(thisYear);
  const data = useLoad(() => api.studio.brandInsights(year), [year]);
  const years = Array.from({ length: 4 }, (_, i) => thisYear - i);

  return (
    <>
      <PageHeader
        title="브랜드 분석"
        desc="광고·판촉 쿠폰·협찬·체험단·B2B 이용권에 쓴 돈과, 그 결과 사람들이 보고·저장하고·요리하고·산 흐름을 한 해 단위로 봐요."
        actions={
          <Field label="연도" className="w-36">
            <select className="input" value={year} onChange={(e) => setYear(Number(e.target.value))}>
              {years.map((y) => <option key={y} value={y}>{y}년</option>)}
            </select>
          </Field>
        }
      />
      <Async state={data} rows={6}>
        {(d) => {
          const total = d.byChannel.reduce((a, c) => a + c.krw, 0);
          const next = d.tier === "STANDARD" ? { label: tierLabel.GOLD, need: TIER_GOLD_KRW - d.yearSpendKrw } : d.tier === "GOLD" ? { label: tierLabel.ROYAL, need: TIER_ROYAL_KRW - d.yearSpendKrw } : undefined;
          const f = d.funnel;
          return (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Stat tone="olive" label={`${year}년 집행액`} value={won(d.yearSpendKrw)} sub={d.name} />
                <div className="rounded-[16px] border border-line bg-white p-4">
                  <div className="text-[12px] font-semibold text-muted">브랜드 등급</div>
                  <div className="mt-1.5"><Badge tone={tierTone[d.tier]} className="text-[14px]">{tierLabel[d.tier]}</Badge></div>
                  <div className="mt-1 text-[12px] text-muted">{tierRule[d.tier]}</div>
                </div>
                <Stat label="구매 매출" value={won(f.salesKrw)} sub={`구매 ${f.purchases.toLocaleString("ko-KR")}건`} />
                <Stat label="비용 대비 매출" value={d.yearSpendKrw > 0 ? `${Math.round((f.salesKrw / d.yearSpendKrw) * 100).toLocaleString("ko-KR")}%` : "–"} sub="구매 매출 ÷ 집행액" />
              </div>
              {next && next.need > 0 && (
                <Notice tone="info">올해 {won(next.need)}을 더 집행하면 {next.label} 등급이 돼요. (로열: 연 1,000만 원 이상 · 골드: 연 300만 원 이상)</Notice>
              )}
              <div className="grid gap-4 xl:grid-cols-2">
                <Card title="채널별 집행액" desc="어디에 얼마를 썼는지">
                  {total === 0 ? <p className="text-[14px] text-muted">{year}년에 집행한 금액이 없어요.</p> : (
                    <>
                      <StackedBar total={total} segments={d.byChannel.filter((c) => c.krw > 0).map((c) => ({ key: c.channel, label: channelLabel[c.channel], value: c.krw, color: channelColor[c.channel] }))} />
                      <TableWrap>
                        <table className="tbl mt-3">
                          <thead><tr><th>채널</th><th className="num">집행액</th><th className="num">비중</th></tr></thead>
                          <tbody>
                            {d.byChannel.map((c) => (
                              <tr key={c.channel}>
                                <td><span className="mr-2 inline-block size-2.5 rounded-full align-middle" style={{ background: channelColor[c.channel] }} aria-hidden />{channelLabel[c.channel]}</td>
                                <td className="num">{won(c.krw)}</td>
                                <td className="num">{total > 0 ? pct(c.krw / total) : "–"}</td>
                              </tr>
                            ))}
                          </tbody>
                          <tfoot><tr><td>합계</td><td className="num">{won(total)}</td><td className="num">100%</td></tr></tfoot>
                        </table>
                      </TableWrap>
                    </>
                  )}
                </Card>
                <Card title="깔때기" desc="노출 → 클릭 → 저장 → 요리 → 구매">
                  <Funnel steps={[
                    { label: "노출", value: f.impressions },
                    { label: "클릭", value: f.clicks },
                    { label: "저장", value: f.saves },
                    { label: "요리", value: f.cooks },
                    { label: "구매", value: f.purchases },
                  ]} />
                </Card>
              </div>
              <Notice tone="neutral">숫자는 모두 묶어서 센 값이에요. 개인을 알아볼 수 있는 정보는 담지 않아요.</Notice>
            </div>
          );
        }}
      </Async>
    </>
  );
}

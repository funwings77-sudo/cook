"use client";
import { useState } from "react";
import type { BrandTier } from "@sotdam/shared";
import { Async, Badge, Card, Empty, Field, PageHeader, TableWrap } from "@/components/ui";
import { Tabs } from "@/components/v4";
import { api } from "@/lib/api";
import { num, won } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";
import { channelLabel, tierLabel, tierRule, tierTone, type Channel } from "@/lib/v4";

const CHANNELS: Channel[] = ["ADS", "PROMOTION", "SPONSORSHIP", "TESTER", "B2B"];

export default function BrandsPage() {
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(thisYear);
  const [tier, setTier] = useState<BrandTier | "ALL">("ALL");
  const list = useLoad(() => api.master.brands(year), [year]);

  return (
    <>
      <PageHeader
        title="브랜드"
        desc={`사업자별 연간 집행액과 등급이에요. 로열: ${tierRule.ROYAL} · 골드: ${tierRule.GOLD}.`}
        actions={
          <Field label="연도" className="w-36">
            <select className="input" value={year} onChange={(e) => setYear(Number(e.target.value))}>
              {Array.from({ length: 4 }, (_, i) => thisYear - i).map((y) => <option key={y} value={y}>{y}년</option>)}
            </select>
          </Field>
        }
      />
      <Tabs label="등급" value={tier} onChange={setTier} items={[
        { value: "ALL", label: `전체 ${list.data ? num(list.data.length) : ""}` },
        ...(["ROYAL", "GOLD", "STANDARD"] as BrandTier[]).map((t) => ({ value: t, label: `${tierLabel[t]} ${list.data ? num(list.data.filter((b) => b.tier === t).length) : ""}` })),
      ]} />
      <Card pad={false}>
        <Async state={list} empty={(d) => (d.length === 0 ? <div className="p-4"><Empty title={`${year}년에 집행한 브랜드가 없어요`} /></div> : null)}>
          {(d) => {
            const rows = (tier === "ALL" ? d : d.filter((b) => b.tier === tier)).sort((a, b) => b.yearSpendKrw - a.yearSpendKrw);
            if (rows.length === 0) return <div className="p-4"><Empty title="이 등급의 브랜드가 없어요" /></div>;
            return (
              <TableWrap>
                <table className="tbl">
                  <thead><tr><th>브랜드</th><th>등급</th><th className="num">연간 집행액</th>{CHANNELS.map((c) => <th key={c} className="num">{channelLabel[c]}</th>)}<th className="num">구매 매출</th></tr></thead>
                  <tbody>
                    {rows.map((b) => {
                      const ch = (c: Channel) => b.byChannel.find((x) => x.channel === c)?.krw ?? 0;
                      return (
                        <tr key={b.brandId}>
                          <td className="font-semibold">{b.name}</td>
                          <td><Badge tone={tierTone[b.tier]}>{tierLabel[b.tier]}</Badge></td>
                          <td className="num font-semibold">{won(b.yearSpendKrw)}</td>
                          {CHANNELS.map((c) => <td key={c} className="num text-[13px]">{ch(c) ? won(ch(c)) : <span className="text-muted">–</span>}</td>)}
                          <td className="num">{won(b.funnel.salesKrw)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </TableWrap>
            );
          }}
        </Async>
      </Card>
    </>
  );
}

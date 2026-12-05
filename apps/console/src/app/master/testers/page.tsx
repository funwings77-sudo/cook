"use client";
import { useState } from "react";
import type { TesterCampaignStatus } from "@sotdam/shared";
import { Async, Badge, Card, Empty, PageHeader, TableWrap } from "@/components/ui";
import { Tabs } from "@/components/v4";
import { api } from "@/lib/api";
import { dateLabel, num } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";
import { testerStatusLabel, testerStatusTone } from "@/lib/v4";

export default function MasterTestersPage() {
  const list = useLoad(() => api.master.testerCampaigns(), []);
  const [tab, setTab] = useState<TesterCampaignStatus | "ALL">("ALL");
  return (
    <>
      <PageHeader title="체험단" desc="브랜드가 연 체험단 전체예요. 지원자 배송지는 그 브랜드만 보고, 리뷰 기한 30일 뒤 자동으로 지워져요. 체험단 리뷰에는 '체험단(무상 제공)' 표시가 붙어요." />
      <Tabs label="상태" value={tab} onChange={setTab} items={[
        { value: "ALL", label: "전체" },
        ...(["RECRUITING", "SELECTED", "REVIEWING", "ENDED"] as TesterCampaignStatus[]).map((s) => ({ value: s, label: `${testerStatusLabel[s]} ${list.data ? num(list.data.filter((c) => c.status === s).length) : ""}` })),
      ]} />
      <Card pad={false}>
        <Async state={list} empty={(d) => (d.length === 0 ? <div className="p-4"><Empty title="체험단이 없어요" /></div> : null)}>
          {(d) => {
            const rows = tab === "ALL" ? d : d.filter((c) => c.status === tab);
            if (rows.length === 0) return <div className="p-4"><Empty title="이 상태의 체험단이 없어요" /></div>;
            return (
              <TableWrap>
                <table className="tbl">
                  <thead><tr><th>체험단</th><th>브랜드</th><th>상태</th><th className="num">지원 / 모집</th><th>지원 마감</th><th>리뷰 기한</th></tr></thead>
                  <tbody>
                    {rows.map((c) => (
                      <tr key={c.id}>
                        <td><div className="flex items-center gap-3">
                          {c.product.imageUrl ? <img src={c.product.imageUrl} alt="" className="size-10 rounded-[10px] bg-stone object-cover" /> : <span className="size-10 rounded-[10px] bg-stone" aria-hidden />}
                          <div className="min-w-0"><p className="truncate font-semibold">{c.title}</p><p className="truncate text-[12px] text-muted">{c.product.title}{c.product.adultOnly ? " · 성인만" : ""}</p></div>
                        </div></td>
                        <td className="whitespace-nowrap">{c.brand.displayName}</td>
                        <td><Badge tone={testerStatusTone[c.status]}>{testerStatusLabel[c.status]}</Badge></td>
                        <td className="num">{num(c.applicants)} / {num(c.slots)}</td>
                        <td className="whitespace-nowrap text-[13px]">{dateLabel(c.applyBy)}</td>
                        <td className="whitespace-nowrap text-[13px]">{dateLabel(c.reviewBy)}</td>
                      </tr>
                    ))}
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

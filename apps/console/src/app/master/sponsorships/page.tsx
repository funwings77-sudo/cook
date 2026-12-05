"use client";
import { useState } from "react";
import type { SponsorshipStatus } from "@sotdam/shared";
import { Async, Badge, Card, Empty, PageHeader, Stat, TableWrap } from "@/components/ui";
import { AdLabel, Tabs } from "@/components/v4";
import { api } from "@/lib/api";
import { dateLabel, dateTimeLabel, num, won } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";
import { SPONSOR_CREATOR_SHARE, sponsorshipStatusLabel, sponsorshipStatusTone } from "@/lib/v4";

const PAID: SponsorshipStatus[] = ["ACCEPTED", "DELIVERED", "COMPLETED"];

export default function MasterSponsorshipsPage() {
  const list = useLoad(() => api.master.sponsorships(), []);
  const [tab, setTab] = useState<SponsorshipStatus | "ALL">("ALL");
  return (
    <>
      <PageHeader title="협찬" desc={`브랜드 협찬 지원·진행 현황이에요. 결제된 협찬비는 레시피 검수를 통과하면 크리에이터 ${Math.round(SPONSOR_CREATOR_SHARE * 100)}% · 플랫폼 ${100 - Math.round(SPONSOR_CREATOR_SHARE * 100)}%로 나뉘고, 제출 기한이 지나면 자동 환불돼요.`} />
      <Async state={list} empty={(d) => (d.length === 0 ? <Empty title="협찬 지원이 없어요" /> : null)}>
        {(d) => {
          const paid = d.filter((a) => PAID.includes(a.status));
          const paidKrw = paid.reduce((s, a) => s + a.brief.feeKrw, 0);
          const rows = tab === "ALL" ? d : d.filter((a) => a.status === tab);
          return (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <Stat tone="olive" label="결제된 협찬비" value={won(paidKrw)} sub={`${num(paid.length)}건`} />
                <Stat label="플랫폼 몫(15%)" value={won(paidKrw - Math.round(paidKrw * SPONSOR_CREATOR_SHARE))} />
                <Stat label="검수 대기(제출됨)" value={num(d.filter((a) => a.status === "DELIVERED").length)} sub="레시피 검수 큐에서 확인" />
              </div>
              <Tabs label="상태" value={tab} onChange={setTab} items={[
                { value: "ALL", label: "전체" },
                ...(Object.keys(sponsorshipStatusLabel) as SponsorshipStatus[]).filter((s) => d.some((a) => a.status === s)).map((s) => ({ value: s, label: `${sponsorshipStatusLabel[s]} ${num(d.filter((a) => a.status === s).length)}` })),
              ]} />
              <Card pad={false}>
                {rows.length === 0 ? <div className="p-4"><Empty title="이 상태의 협찬이 없어요" /></div> : (
                  <TableWrap>
                    <table className="tbl">
                      <thead><tr><th>공고</th><th>브랜드</th><th>크리에이터</th><th>상태</th><th className="num">협찬비</th><th>제출 기한</th><th>제출 레시피</th><th>지원</th></tr></thead>
                      <tbody>
                        {rows.map((a) => (
                          <tr key={a.id}>
                            <td><p className="flex items-center gap-1.5 font-semibold"><AdLabel />{a.brief.title}</p></td>
                            <td className="whitespace-nowrap">{a.brief.brand.displayName}</td>
                            <td className="whitespace-nowrap">{a.creator.displayName}</td>
                            <td><Badge tone={sponsorshipStatusTone[a.status]}>{sponsorshipStatusLabel[a.status]}</Badge></td>
                            <td className="num">{won(a.brief.feeKrw)}</td>
                            <td className="whitespace-nowrap text-[13px]">{dateLabel(a.brief.deliverBy)}</td>
                            <td className="text-[13px]">{a.deliveredRecipe ? a.deliveredRecipe.title : <span className="text-muted">–</span>}</td>
                            <td className="whitespace-nowrap text-[13px] text-muted">{dateTimeLabel(a.createdAt)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </TableWrap>
                )}
              </Card>
            </div>
          );
        }}
      </Async>
    </>
  );
}

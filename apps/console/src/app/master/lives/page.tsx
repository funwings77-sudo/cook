"use client";
import { useState } from "react";
import { levelLabel, type LiveStatus } from "@sotdam/shared";
import { Async, Badge, Card, Empty, PageHeader, TableWrap } from "@/components/ui";
import { Tabs } from "@/components/v4";
import { api } from "@/lib/api";
import { dateTimeLabel, num, won } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";
import { liveStatusLabel, liveStatusTone } from "@/lib/v4";

export default function MasterLivesPage() {
  const list = useLoad(() => api.master.lives(), []);
  const [tab, setTab] = useState<LiveStatus | "ALL">("ALL");
  return (
    <>
      <PageHeader title="라이브" desc="크리에이터가 연 라이브 강좌 전체예요. 방송은 각자 쓰는 외부 서비스에서 하고, 취소하면 결제분은 자동 환불돼요." />
      <Tabs label="상태" value={tab} onChange={setTab} items={[
        { value: "ALL", label: "전체" },
        ...(["SCHEDULED", "LIVE", "ENDED", "CANCELED"] as LiveStatus[]).map((s) => ({ value: s, label: `${liveStatusLabel[s]} ${list.data ? num(list.data.filter((l) => l.status === s).length) : ""}` })),
      ]} />
      <Card pad={false}>
        <Async state={list} empty={(d) => (d.length === 0 ? <div className="p-4"><Empty title="라이브가 없어요" /></div> : null)}>
          {(d) => {
            const rows = (tab === "ALL" ? d : d.filter((l) => l.status === tab)).sort((a, b) => b.startsAt.localeCompare(a.startsAt));
            if (rows.length === 0) return <div className="p-4"><Empty title="이 상태의 라이브가 없어요" /></div>;
            return (
              <TableWrap>
                <table className="tbl">
                  <thead><tr><th>라이브</th><th>크리에이터</th><th>상태</th><th>시작</th><th className="num">가격</th><th className="num">참석 신청</th><th>다시 보기</th></tr></thead>
                  <tbody>
                    {rows.map((l) => (
                      <tr key={l.id}>
                        <td><p className="font-semibold">{l.title}</p><p className="text-[12px] text-muted">{levelLabel[l.level]} · {l.minutes}분{l.classId ? ` · 클래스 #${l.classId}` : ""}</p></td>
                        <td className="whitespace-nowrap">{l.creator.displayName}</td>
                        <td><Badge tone={liveStatusTone[l.status]}>{liveStatusLabel[l.status]}</Badge></td>
                        <td className="whitespace-nowrap text-[13px]">{dateTimeLabel(l.startsAt)}</td>
                        <td className="num whitespace-nowrap">{l.priceKrw === 0 ? "무료" : won(l.priceKrw)}{l.includedInMaster && <><br /><span className="text-[12px] text-muted">마스터 패스 무료</span></>}</td>
                        <td className="num">{num(l.rsvpCount)}{l.capacity ? <span className="text-muted"> / {num(l.capacity)}</span> : ""}</td>
                        <td>{l.replayAvailable ? <Badge tone="sage">있음</Badge> : <span className="text-muted">–</span>}</td>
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

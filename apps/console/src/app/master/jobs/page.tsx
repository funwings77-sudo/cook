"use client";
import { Async, Badge, Card, Empty, PageHeader, TableWrap, Button } from "@/components/ui";
import { api } from "@/lib/api";
import { dateLabel, employmentLabel, jobRoleLabel, jobStatusLabel, jobStatusTone, num } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";

export default function MasterJobsPage() {
  const list = useLoad(() => api.master.jobs(), []);
  return (
    <>
      <PageHeader
        title="채용 공고"
        desc="사업자가 올린 모든 공고예요. 신고로 숨길 공고는 '신고' 화면에서 처리해요."
        actions={<Button variant="outline" className="min-h-12" onClick={list.reload}>새로고침</Button>}
      />
      <Card pad={false}>
        <Async state={list} rows={6} empty={(d) => (d.length === 0 ? <div className="p-4"><Empty title="아직 공고가 없어요" /></div> : null)}>
          {(d) => (
            <TableWrap>
              <table className="tbl">
                <thead>
                  <tr><th>공고</th><th>사업자</th><th>직무·형태</th><th>지역</th><th>상태</th><th className="num">지원</th><th>게시일</th><th>마감일</th></tr>
                </thead>
                <tbody>
                  {d.map((j) => (
                    <tr key={j.id}>
                      <td>
                        <p className="font-semibold">{j.title}</p>
                        <p className="text-[12px] text-muted">{j.salaryText}</p>
                      </td>
                      <td className="whitespace-nowrap text-[13px]">{j.studio.name}<br /><span className="text-muted">@{j.studio.handle}</span></td>
                      <td className="whitespace-nowrap text-[13px]">{jobRoleLabel[j.role] ?? j.role}<br /><span className="text-muted">{employmentLabel[j.employment] ?? j.employment}</span></td>
                      <td className="text-[13px]">{j.region}</td>
                      <td>
                        <div className="flex flex-wrap gap-1">
                          <Badge tone={jobStatusTone[j.status] ?? "neutral"}>{jobStatusLabel[j.status] ?? j.status}</Badge>
                          {j.featured && <Badge tone="saffron">상단 노출</Badge>}
                        </div>
                      </td>
                      <td className="num">{j.applicationCount != null ? num(j.applicationCount) : "–"}</td>
                      <td className="whitespace-nowrap text-[13px] text-muted">{dateLabel(j.openedAt)}</td>
                      <td className="whitespace-nowrap text-[13px] text-muted">{dateLabel(j.closesAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          )}
        </Async>
      </Card>
    </>
  );
}

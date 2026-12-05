"use client";
import Link from "next/link";
import { BusinessOnly } from "@/components/business-only";
import { HiringBanner } from "@/components/jobs";
import { Async, Badge, Card, Empty, LinkButton, PageHeader, TableWrap } from "@/components/ui";
import { api } from "@/lib/api";
import { dateLabel, employmentLabel, jobRoleLabel, jobStatusLabel, jobStatusTone, num } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";

export default function JobsPage() {
  return <BusinessOnly><Jobs /></BusinessOnly>;
}

function Jobs() {
  const list = useLoad(() => api.studio.jobs(), []);
  const hiring = useLoad(() => api.studio.hiring(), []);
  return (
    <>
      <PageHeader
        title="채용"
        desc="주방·제과·양조 인력을 찾는 공고를 올리고 지원자를 관리해요. 지원자는 솥담 수료 확인서를 함께 붙일 수 있어요."
        actions={<LinkButton href="/studio/jobs/new" variant="primary">공고 만들기</LinkButton>}
      />
      <HiringBanner h={hiring.data} />
      <Card pad={false}>
        <Async state={list} rows={4} empty={(d) => (d.length === 0 ? <div className="p-4"><Empty title="아직 공고가 없어요" desc="공고를 만들어 저장해 두고, 준비되면 게시하세요." action={<LinkButton href="/studio/jobs/new" variant="dark">공고 만들기</LinkButton>} /></div> : null)}>
          {(d) => (
            <TableWrap>
              <table className="tbl">
                <thead><tr><th>공고</th><th>상태</th><th>직무·형태</th><th>지역</th><th>게시 기간</th><th className="num">지원자</th></tr></thead>
                <tbody>
                  {d.map((j) => (
                    <tr key={j.id}>
                      <td>
                        <Link href={`/studio/jobs/${j.id}`} className="inline-flex min-h-12 items-center font-semibold underline-offset-2 hover:underline">{j.title}</Link>
                        {j.featured && <Badge tone="saffron" className="ml-2">상단 노출</Badge>}
                      </td>
                      <td><Badge tone={jobStatusTone[j.status]}>{jobStatusLabel[j.status]}</Badge></td>
                      <td className="whitespace-nowrap text-[13px]">{jobRoleLabel[j.role] ?? j.role} · {employmentLabel[j.employment] ?? j.employment}</td>
                      <td className="text-[13px]">{j.region}</td>
                      <td className="whitespace-nowrap text-[13px] text-muted">{j.openedAt ? `${dateLabel(j.openedAt)} ~ ${dateLabel(j.closesAt)}` : "–"}</td>
                      <td className="num">{num(j.applicationCount)}</td>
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

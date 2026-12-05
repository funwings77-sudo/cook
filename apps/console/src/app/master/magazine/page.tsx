"use client";
import Link from "next/link";
import { Async, Badge, Card, Empty, LinkButton, PageHeader, TableWrap } from "@/components/ui";
import { api } from "@/lib/api";
import { dateLabel, monthLabel } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";

export default function MagazineListPage() {
  const list = useLoad(() => api.master.magazine(), []);
  return (
    <>
      <PageHeader
        title="매거진"
        desc="월간 디지털 매거진을 엮어요. 섹션마다 글과 레시피·가이드를 묶고, 첫 섹션은 무료 회원도 봐요."
        actions={<LinkButton href="/master/magazine/new" variant="primary" className="min-h-12">새 호 만들기</LinkButton>}
      />
      <Card pad={false}>
        <Async state={list} empty={(d) => (d.length === 0 ? <div className="p-4"><Empty title="아직 만든 호가 없어요" action={<LinkButton href="/master/magazine/new" variant="dark" className="min-h-12">새 호 만들기</LinkButton>} /></div> : null)}>
          {(d) => (
            <TableWrap>
              <table className="tbl">
                <thead><tr><th>호</th><th>발행 월</th><th>상태</th><th>공개일</th><th /></tr></thead>
                <tbody>
                  {[...d].sort((a, b) => b.month.localeCompare(a.month)).map((m) => (
                    <tr key={m.slug}>
                      <td><div className="flex items-center gap-3">
                        {m.coverUrl ? <img src={m.coverUrl} alt="" className="size-12 rounded-[10px] bg-stone object-cover" /> : <span className="size-12 rounded-[10px] bg-stone" aria-hidden />}
                        <div className="min-w-0">
                          <Link href={`/master/magazine/${encodeURIComponent(m.slug)}`} className="block truncate font-semibold underline-offset-2 hover:underline">{m.title}</Link>
                          <p className="truncate text-[12px] text-muted">{m.slug}</p>
                        </div>
                      </div></td>
                      <td className="whitespace-nowrap">{monthLabel(m.month)}</td>
                      <td>{m.published ? <Badge tone="olive">공개</Badge> : <Badge>작성 중</Badge>}</td>
                      <td className="whitespace-nowrap text-[13px] text-muted">{dateLabel(m.publishedAt)}</td>
                      <td><Link href={`/master/magazine/${encodeURIComponent(m.slug)}`} className="inline-flex min-h-12 items-center whitespace-nowrap rounded-full px-3 text-[13px] font-semibold hover:bg-stone">편집 →</Link></td>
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

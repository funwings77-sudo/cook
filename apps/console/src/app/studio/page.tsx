"use client";
import Link from "next/link";
import { useState } from "react";
import { categoryLabel } from "@sotdam/shared";
import { StackedBar } from "@/components/charts";
import { Async, Badge, Card, Empty, LinkButton, MonthPicker, PageHeader, Stat, TableWrap } from "@/components/ui";
import { api } from "@/lib/api";
import { dateLabel, DEFAULT_RATES, monthLabel, num, streamColor, streamName, thisMonth, won } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";

export default function StudioDashboardPage() {
  const [month, setMonth] = useState(thisMonth());
  const dash = useLoad(() => api.studio.dashboard(month), [month]);

  return (
    <>
      <PageHeader
        title="대시보드"
        desc="이번 달 예상 수익과 내 레시피가 부엌에서 얼마나 쓰였는지 봐요. 예상 수익은 월 마감 전까지 바뀔 수 있어요."
        actions={<MonthPicker value={month} onChange={setMonth} max={thisMonth()} />}
      />
      <Async state={dash} rows={6}>
        {(d) => {
          const streams = [...d.byStream].sort((a, b) => b.amount - a.amount);
          return (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Stat tone="olive" label={`${monthLabel(d.month)} 예상 수익`} value={won(d.estimatedEarnings.amount)} sub="세전 · 마감 전 추정" />
                <Stat
                  label="다음 지급"
                  value={d.nextPayout ? won(d.nextPayout.amount) : "–"}
                  sub={d.nextPayout ? `${dateLabel(d.nextPayout.date)} 지급 예정` : `최소 ${won(DEFAULT_RATES.minPayout)} 이상일 때 지급돼요`}
                />
                <Stat
                  label="검수 대기 레시피"
                  value={<Link href="/studio/recipes" className="underline-offset-4 hover:underline">{num(d.pendingReview)}개</Link>}
                  sub="검수가 끝나면 공개돼요"
                />
                <Stat label="팔로워" value={num(d.followers)} />
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <Stat label="요리 완료" value={num(d.cookCompletes)} sub={`1회 ${DEFAULT_RATES.points.COOK_COMPLETE}점 · 가장 큰 점수`} />
                <Stat label="30초 이상 보기" value={num(d.qualifiedViews)} sub={`1회 ${DEFAULT_RATES.points.QUALIFIED_VIEW}점`} />
                <Stat label="저장" value={num(d.saves)} sub={`1회 ${DEFAULT_RATES.points.SAVE}점`} />
              </div>

              <Card title="수익원별 예상 수익" desc="어디에서 벌었는지 한눈에. 자세한 계산 방법은 수익·정산에서 볼 수 있어요." actions={<LinkButton href="/studio/earnings">정산 보기</LinkButton>}>
                {streams.length === 0 || d.estimatedEarnings.amount === 0 ? (
                  <Empty title="아직 이번 달 수익이 없어요" desc="레시피가 공개되고 구독자가 요리를 완료하면 여기에 쌓여요." />
                ) : (
                  <StackedBar
                    segments={streams.map((s, i) => ({ key: s.stream, label: streamName(s.stream), value: s.amount, color: streamColor(s.stream, i) }))}
                  />
                )}
              </Card>

              <Card title="많이 쓰인 레시피" desc="점수 = 요리 완료·저장·별점·30초 이상 보기 합계(검증 레시피 ×1.2)" pad={false}>
                {d.topRecipes.length === 0 ? (
                  <div className="p-4"><Empty title="아직 점수가 쌓인 레시피가 없어요" action={<LinkButton href="/studio/recipes/new" variant="primary">레시피 올리기</LinkButton>} /></div>
                ) : (
                  <TableWrap>
                    <table className="tbl">
                      <thead>
                        <tr><th>#</th><th>레시피</th><th>분류</th><th className="num">점수</th><th className="num">예상 수익</th></tr>
                      </thead>
                      <tbody>
                        {d.topRecipes.map((t, i) => (
                          <tr key={t.recipe.id}>
                            <td className="w-8 text-muted tabular-nums">{i + 1}</td>
                            <td>
                              <Link href={`/studio/recipes/${t.recipe.id}`} className="font-semibold hover:underline">{t.recipe.title}</Link>
                              {t.recipe.verified && <Badge tone="sage" className="ml-2">검증됨</Badge>}
                            </td>
                            <td className="text-muted">{categoryLabel[t.recipe.category]}</td>
                            <td className="num">{num(t.points)}</td>
                            <td className="num font-semibold">{won(t.earnings)}</td>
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

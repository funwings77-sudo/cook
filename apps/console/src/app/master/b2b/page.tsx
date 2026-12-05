"use client";
import Link from "next/link";
import { useState } from "react";
import { StackedBar } from "@/components/charts";
import { Async, Card, MonthPicker, PageHeader, Stat } from "@/components/ui";
import { api } from "@/lib/api";
import { monthLabel, num, thisMonth, won } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";

export default function MasterB2bPage() {
  const [month, setMonth] = useState(thisMonth());
  const data = useLoad(() => api.master.b2b(month), [month]);
  return (
    <>
      <PageHeader
        title="B2B 현황"
        desc="사업자 상품(채용·팀 이용권·데이터 API)의 결제 금액과 사용량이에요. 금액은 부가세 포함이에요."
        actions={<MonthPicker value={month} onChange={setMonth} max={thisMonth()} />}
      />
      <Async state={data} rows={5}>
        {(d) => {
          const total = d.hiringKrw + d.teamSeatsKrw + d.apiKrw;
          return (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Stat tone="olive" label={`${monthLabel(d.month)} B2B 합계`} value={won(total)} sub="부가세 포함" />
                <Stat label="채용 매출" value={won(d.hiringKrw)} sub="공고 1건 + 채용 이용권" />
                <Stat label="팀 이용권 매출" value={won(d.teamSeatsKrw)} />
                <Stat label="데이터 API 매출" value={won(d.apiKrw)} sub="PRO 요금제" />
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <Stat label="활성 팀" value={`${num(d.activeTeams)}곳`} />
                <Link href="/master/jobs" className="block rounded-[16px] hover:ring-1 hover:ring-ink">
                  <Stat label="게시 중 공고" value={`${num(d.openJobs)}건`} sub="눌러서 공고 목록 보기" />
                </Link>
                <Stat label="API 호출" value={`${num(d.apiCalls)}회`} sub="이 달 전체 키 합계" />
              </div>
              <Card title="매출 구성">
                {total > 0 ? (
                  <StackedBar segments={[
                    { key: "hiring", label: "채용", value: d.hiringKrw, color: "#1f3a2e" },
                    { key: "team", label: "팀 이용권", value: d.teamSeatsKrw, color: "#f0b429" },
                    { key: "api", label: "데이터 API", value: d.apiKrw, color: "#8fa99a" },
                  ]} />
                ) : <p className="text-[14px] text-muted">이 달 B2B 결제가 없어요.</p>}
              </Card>
              <Card title="가격과 배분 기준" desc="docs/FEATURES.md 3장">
                <ul className="space-y-1.5 text-[13px] leading-relaxed">
                  <li>채용 공고 1건 <b>₩29,000</b>(30일) · 채용 이용권 <b>월 ₩99,000</b>(공고 무제한 + 상단 노출). 플랫폼 매출 100%.</li>
                  <li>팀 이용권 좌석당 <b>월 ₩19,900</b>(1~200석, 3·6·12개월 5·10·15% 할인). 공급가의 50%를 <b>팀 이용권 클래스 배분</b>(시청 분 기준).</li>
                  <li>데이터 API PRO <b>월 ₩99,000</b>(월 10만 회). FREE는 월 1,000회. 공급가의 50%를 <b>데이터 API 배분</b>(동의 크리에이터, 내보낸 레시피 수 기준).</li>
                  <li>모두 웹 결제 전용이에요(앱에서는 팔지 않아요).</li>
                </ul>
              </Card>
            </div>
          );
        }}
      </Async>
    </>
  );
}

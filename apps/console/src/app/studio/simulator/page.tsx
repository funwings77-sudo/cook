"use client";
import { useState } from "react";
import { StackedBar } from "@/components/charts";
import { Button, Card, Empty, Notice, PageHeader, TableWrap } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { DEFAULT_RATES, num, pct, streamColor, streamName, won } from "@/lib/format";

type Input = {
  subscribersReached: number; cookCompletes: number; saves: number; qualifiedViews: number; adImpressions: number;
  paidSales: number; paidPriceKrw: number; classSales: number; classPriceKrw: number; tips: number;
};
type Result = Awaited<ReturnType<typeof api.studio.simulate>>;

const FIELDS: { key: keyof Input; label: string; max: number; step: number; help: string; unit?: string }[] = [
  { key: "subscribersReached", label: "내 레시피를 쓴 구독자 수", max: 5000, step: 10, help: "한 달 동안 내 레시피를 한 번이라도 쓴 구독자", unit: "명" },
  { key: "cookCompletes", label: "요리 완료", max: 20000, step: 10, help: `1회 ${DEFAULT_RATES.points.COOK_COMPLETE}점`, unit: "회" },
  { key: "saves", label: "저장", max: 20000, step: 10, help: `1회 ${DEFAULT_RATES.points.SAVE}점`, unit: "회" },
  { key: "qualifiedViews", label: "30초 이상 보기", max: 100000, step: 100, help: `1회 ${DEFAULT_RATES.points.QUALIFIED_VIEW}점`, unit: "회" },
  { key: "adImpressions", label: "내 페이지 광고 노출", max: 500000, step: 1000, help: `광고 순수익의 ${pct(DEFAULT_RATES.adCreatorShare)}`, unit: "회" },
  { key: "paidSales", label: "단품 레시피 판매", max: 1000, step: 1, help: `순매출의 ${pct(DEFAULT_RATES.paidRecipeCreatorShare)}`, unit: "건" },
  { key: "paidPriceKrw", label: "단품 레시피 가격", max: 30000, step: 500, help: "부가세 포함 판매가", unit: "원" },
  { key: "classSales", label: "클래스 판매", max: 500, step: 1, help: `순매출의 ${pct(DEFAULT_RATES.classCreatorShare)}`, unit: "건" },
  { key: "classPriceKrw", label: "클래스 가격", max: 200000, step: 1000, help: "부가세 포함 판매가", unit: "원" },
  { key: "tips", label: "응원 건수", max: 500, step: 1, help: `순매출의 ${pct(DEFAULT_RATES.tipCreatorShare)}`, unit: "건" },
];

export default function SimulatorPage() {
  const [input, setInput] = useState<Input>({
    subscribersReached: 300, cookCompletes: 800, saves: 1200, qualifiedViews: 6000, adImpressions: 40000,
    paidSales: 20, paidPriceKrw: 3000, classSales: 5, classPriceKrw: 39000, tips: 10,
  });
  const [result, setResult] = useState<Result>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const points = input.cookCompletes * DEFAULT_RATES.points.COOK_COMPLETE + input.saves * DEFAULT_RATES.points.SAVE + input.qualifiedViews * DEFAULT_RATES.points.QUALIFIED_VIEW;

  async function run() {
    setBusy(true); setError(undefined);
    try { setResult(await api.studio.simulate(input)); }
    catch (e) { setError(errorMessage(e)); }
    finally { setBusy(false); }
  }

  return (
    <>
      <PageHeader title="수익 시뮬레이터" desc="숫자를 바꿔 보고 한 달 수익이 어떻게 달라지는지 확인해요. 계산은 서버의 현재 정책으로 해요." />
      <div className="grid gap-4 xl:grid-cols-[1fr_400px]">
        <Card title="한 달 활동 가정" actions={<Button variant="primary" onClick={run} busy={busy}>계산하기</Button>}>
          <div className="grid gap-x-6 gap-y-4 md:grid-cols-2">
            {FIELDS.map((f) => (
              <div key={f.key}>
                <div className="flex items-baseline justify-between gap-2">
                  <label htmlFor={`f-${f.key}`} className="label mb-0">{f.label}</label>
                  <span className="text-[12px] text-muted">{f.help}</span>
                </div>
                <div className="mt-1.5 flex items-center gap-3">
                  <input
                    type="range" min={0} max={f.max} step={f.step} value={Math.min(input[f.key], f.max)}
                    onChange={(e) => setInput({ ...input, [f.key]: Number(e.target.value) })}
                    className="w-full accent-olive" aria-label={`${f.label} 슬라이더`}
                  />
                  <div className="flex w-36 shrink-0 items-center gap-1">
                    <input
                      id={`f-${f.key}`} type="number" min={0} step={f.step} value={input[f.key]}
                      onChange={(e) => setInput({ ...input, [f.key]: Math.max(0, Number(e.target.value) || 0) })}
                      className="input py-1.5 text-right tabular-nums"
                    />
                    <span className="w-5 text-[12px] text-muted">{f.unit}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
          <p className="mt-4 text-[13px] text-muted">이 가정의 참여 점수: <b className="text-ink tabular-nums">{num(points)}점</b> (별점 제외, 검증 레시피면 ×{DEFAULT_RATES.verifiedMultiplier})</p>
        </Card>

        <div className="space-y-4">
          <Card title="예상 결과">
            {error && <Notice tone="neutral" title="계산하지 못했어요">{error}</Notice>}
            {!result && !error && <Empty title="숫자를 정하고 계산하기를 눌러 주세요" />}
            {result && (
              <div className="space-y-4">
                <StackedBar segments={result.lines.map((l, i) => ({ key: l.stream + i, label: streamName(l.stream), value: l.amount, color: streamColor(l.stream, i) }))} />
                <TableWrap>
                  <table className="tbl">
                    <tbody>
                      <tr><td>수익 합계(세전)</td><td className="num">{won(result.gross)}</td></tr>
                      <tr><td>원천징수 {pct(DEFAULT_RATES.withholdingRate)}</td><td className="num">−{won(result.withholding)}</td></tr>
                    </tbody>
                    <tfoot><tr><td>예상 실수령</td><td className="num text-[17px]">{won(result.net)}</td></tr></tfoot>
                  </table>
                </TableWrap>
                <p className="text-[12px] text-muted">실제 금액은 구독자 수·이용 패턴·환불에 따라 달라져요. 사업자는 원천징수 대신 세금계산서를 발행해요.</p>
              </div>
            )}
          </Card>

          <Card title="구독 수익은 '내 레시피를 쓴 사람' 몫에서 나와요">
            <div className="space-y-2 text-[13px] leading-relaxed text-muted">
              <p>
                솥담은 <b className="text-ink">사용자 중심 배분</b>을 해요. 구독료를 모두 한 통에 모아 조회수 순으로 나누지 않고,
                구독자 한 명 한 명의 돈을 <b className="text-ink">그 사람이 실제로 요리한 크리에이터</b>에게만 나눠요.
              </p>
              <ol className="list-decimal space-y-1 pl-5">
                <li>구독료에서 부가세(÷{1 + DEFAULT_RATES.vatRate})와 스토어·결제 수수료를 빼면 순매출이에요.</li>
                <li>순매출의 {pct(DEFAULT_RATES.subPoolRate)}가 그 구독자의 크리에이터 몫이에요.</li>
                <li>그 몫을 구독자가 한 달 동안 남긴 점수 비율대로 나눠요.</li>
              </ol>
              <div className="rounded-[12px] bg-stone p-3 text-ink">
                예) 구독자 A의 순매출이 9,000원 → 크리에이터 몫 4,500원.
                A가 내 레시피로 요리 완료 2번(20점), 다른 크리에이터 레시피를 저장 1번(3점) 했다면
                나에게 4,500 × 20/23 ≈ <b>{won(Math.round((4500 * 20) / 23))}</b>.
              </div>
              <p>그래서 많이 보이는 것보다 <b className="text-ink">끝까지 따라 하게 만드는 레시피</b>가 더 많이 벌어요.</p>
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}

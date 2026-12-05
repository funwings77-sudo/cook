"use client";
import { useEffect, useMemo, useState } from "react";
import type { RevenuePolicy } from "@sotdam/shared";
import { Button, Card, ConfirmDialog, Empty, ErrorState, Loading, Notice, PageHeader, TableWrap } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { hasAny, useAuth } from "@/lib/auth";
import { won } from "@/lib/format";

type Unit = "pct" | "krw" | "num" | "x" | "days" | "pp";
type Def = { path: string[]; label: string; unit: Unit; help?: string };
type Group = { title: string; desc?: string; fields: Def[] };

const GROUPS: Group[] = [
  {
    title: "세금·수수료",
    desc: "순매출 = 결제 금액 ÷ (1 + 부가세율) − 채널 수수료",
    fields: [
      { path: ["vatRate"], label: "부가세율", unit: "pct" },
      { path: ["channelFeeRate", "APPLE"], label: "앱스토어(Apple) 수수료", unit: "pct" },
      { path: ["channelFeeRate", "GOOGLE"], label: "구글 플레이 수수료", unit: "pct" },
      { path: ["channelFeeRate", "WEB_PG"], label: "웹 PG 수수료", unit: "pct" },
    ],
  },
  {
    title: "구독 풀",
    desc: "구독 순매출 중 크리에이터에게 가는 몫(사용자 중심 배분)",
    fields: [
      { path: ["subPoolRate", "PLUS"], label: "플러스 크리에이터 풀", unit: "pct" },
      { path: ["subPoolRate", "FAMILY"], label: "패밀리 크리에이터 풀", unit: "pct" },
      { path: ["subPoolRate", "MASTER"], label: "마스터 패스 레시피 풀", unit: "pct" },
      { path: ["classPoolRateMaster"], label: "마스터 패스 클래스 풀", unit: "pct", help: "시청 시간(분) 비율로 배분" },
      { path: ["verifiedMultiplier"], label: "검증 레시피 가중치", unit: "x" },
    ],
  },
  {
    title: "점수",
    desc: "구독 풀 배분에 쓰는 참여 점수",
    fields: [
      { path: ["points", "COOK_COMPLETE"], label: "요리 완료", unit: "num" },
      { path: ["points", "SAVE"], label: "저장", unit: "num" },
      { path: ["points", "RATE"], label: "별점", unit: "num" },
      { path: ["points", "QUALIFIED_VIEW"], label: "30초 이상 보기", unit: "num" },
    ],
  },
  {
    title: "배분율",
    desc: "순매출 중 크리에이터 몫",
    fields: [
      { path: ["adCreatorShare"], label: "크리에이터 페이지 광고", unit: "pct" },
      { path: ["paidRecipeCreatorShare"], label: "단품 레시피", unit: "pct" },
      { path: ["classCreatorShare"], label: "클래스 판매", unit: "pct" },
      { path: ["tipCreatorShare"], label: "응원", unit: "pct" },
      { path: ["tieupCreatorShare"], label: "브랜드 협업", unit: "pct" },
      { path: ["dataLicenseCreatorShare"], label: "데이터 라이선스(동의자)", unit: "pct" },
    ],
  },
  {
    title: "커머스 수수료",
    fields: [
      { path: ["commissionRate", "FOOD"], label: "식품", unit: "pct" },
      { path: ["commissionRate", "MEALKIT"], label: "밀키트", unit: "pct" },
      { path: ["commissionRate", "KITCHENWARE"], label: "주방용품", unit: "pct" },
      { path: ["commissionRate", "APPLIANCE"], label: "가전", unit: "pct" },
      { path: ["commissionRate", "TRADITIONAL_LIQUOR"], label: "전통주", unit: "pct" },
      { path: ["partnerProCommissionDiscount"], label: "파트너 프로 할인", unit: "pp" },
      { path: ["attributionShareOfCommission"], label: "레시피 기여 몫(수수료 중)", unit: "pct" },
      { path: ["attributionWindowDays"], label: "기여 인정 기간", unit: "days" },
      { path: ["bookingCommissionRate"], label: "체험 예약 수수료", unit: "pct" },
    ],
  },
  {
    title: "정산",
    fields: [
      { path: ["withholdingRate"], label: "개인 원천징수율", unit: "pct" },
      { path: ["minPayout"], label: "최소 지급액", unit: "krw", help: "미만이면 다음 달로 이월" },
      { path: ["payoutDayOfMonth"], label: "지급일(매월)", unit: "days" },
    ],
  },
  {
    title: "광고 단가·빈도",
    fields: [
      { path: ["cpmKrw"], label: "CPM 단가(1,000회)", unit: "krw" },
      { path: ["cpcKrw"], label: "CPC 단가", unit: "krw" },
      { path: ["cpcookKrw"], label: "요리 완료당 단가", unit: "krw" },
      { path: ["adFrequencyCapPerDay"], label: "1인 1일 노출 상한", unit: "num" },
      { path: ["adMaxPerCards"], label: "광고 1개당 최소 카드 수", unit: "num", help: "6이면 피드 6장당 최대 1개" },
    ],
  },
];
const ALL = GROUPS.flatMap((g) => g.fields.map((f) => ({ ...f, group: g.title })));
const key = (d: Def) => d.path.join(".");
const isRate = (u: Unit) => u === "pct" || u === "pp";

function getAt(p: RevenuePolicy, path: string[]): number {
  let cur: unknown = p;
  for (const k of path) cur = (cur as Record<string, unknown> | undefined)?.[k];
  return typeof cur === "number" ? cur : NaN;
}
function setAt(p: RevenuePolicy, path: string[], v: number): RevenuePolicy {
  const clone = structuredClone(p) as unknown as Record<string, unknown>;
  let cur = clone;
  for (const k of path.slice(0, -1)) {
    cur[k] = { ...((cur[k] as Record<string, unknown>) ?? {}) };
    cur = cur[k] as Record<string, unknown>;
  }
  cur[path[path.length - 1]] = v;
  return clone as unknown as RevenuePolicy;
}
/** 저장 값(분수) → 입력 값(%) */
const toInput = (v: number, u: Unit) => (Number.isFinite(v) ? String(isRate(u) ? Number((v * 100).toFixed(4)) : v) : "");
/** 입력 값 → 저장 값 */
const fromInput = (s: string, u: Unit) => {
  const n = Number(s);
  if (s.trim() === "" || !Number.isFinite(n)) return NaN;
  return isRate(u) ? Number((n / 100).toFixed(6)) : n;
};
function show(v: number, u: Unit): string {
  if (!Number.isFinite(v)) return "–";
  switch (u) {
    case "pct": return `${Number((v * 100).toFixed(4))}%`;
    case "pp": return `${Number((v * 100).toFixed(4))}%p`;
    case "krw": return won(v);
    case "x": return `×${v}`;
    case "days": return `${v}일`;
    default: return String(v);
  }
}
const SUFFIX: Record<Unit, string> = { pct: "%", pp: "%p", krw: "원", num: "", x: "배", days: "일" };

function validate(d: Def, v: number): string | undefined {
  if (!Number.isFinite(v)) return "숫자를 입력해 주세요";
  if (v < 0) return "0 이상이어야 해요";
  if (isRate(d.unit) && v > 1) return "100% 이하여야 해요";
  if (d.unit === "days" && key(d) === "payoutDayOfMonth" && (v < 1 || v > 28)) return "1~28일 사이로 정해 주세요";
  if ((d.unit === "num" || d.unit === "days" || d.unit === "krw") && !Number.isInteger(v)) return "정수로 입력해 주세요";
  if (d.unit === "x" && v < 1) return "1 이상이어야 해요";
  return undefined;
}

export default function PolicyPage() {
  const { user } = useAuth();
  const isSuper = hasAny(user, ["SUPER_MASTER"]);
  const [original, setOriginal] = useState<RevenuePolicy>();
  const [inputs, setInputs] = useState<Record<string, string>>({});
  const [loadError, setLoadError] = useState<string>();
  const [tick, setTick] = useState(0);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<string>();
  const [saved, setSaved] = useState(false);

  const fill = (p: RevenuePolicy) => {
    setOriginal(p);
    setInputs(Object.fromEntries(ALL.map((d) => [key(d), toInput(getAt(p, d.path), d.unit)])));
  };

  useEffect(() => {
    if (!isSuper) return;
    let alive = true;
    setLoadError(undefined);
    api.master.policy().then((p) => alive && fill(p)).catch((e) => alive && setLoadError(errorMessage(e)));
    return () => { alive = false; };
  }, [isSuper, tick]);

  const errors = useMemo(() => {
    const e: Record<string, string> = {};
    for (const d of ALL) { const m = validate(d, fromInput(inputs[key(d)] ?? "", d.unit)); if (m) e[key(d)] = m; }
    return e;
  }, [inputs]);

  const diff = useMemo(() => {
    if (!original) return [];
    return ALL.flatMap((d) => {
      const before = getAt(original, d.path);
      const after = fromInput(inputs[key(d)] ?? "", d.unit);
      return Number.isFinite(after) && after !== before ? [{ d, before, after }] : [];
    });
  }, [original, inputs]);

  if (!isSuper) {
    return <><PageHeader title="수익 정책" /><Empty title="슈퍼 마스터만 볼 수 있어요" desc="수익 정책은 정산 금액을 바꾸므로 슈퍼 마스터 계정에서만 수정할 수 있어요." /></>;
  }

  async function save() {
    if (!original) return;
    setBusy(true); setSaveError(undefined);
    let next = original;
    for (const { d, after } of diff) next = setAt(next, d.path, after);
    try {
      const res = await api.master.savePolicy(next);
      fill(res ?? next);
      setConfirm(false);
      setSaved(true);
    } catch (e) { setSaveError(errorMessage(e)); } finally { setBusy(false); }
  }

  const hasErrors = Object.keys(errors).length > 0;

  return (
    <>
      <PageHeader
        title="수익 정책"
        desc="비율은 %로 입력하면 분수로 저장돼요(예: 50 → 0.5). 바꾼 값은 다음 집계부터 적용되고, 이미 마감한 달에는 영향을 주지 않아요."
        actions={original && <>
          <Button variant="ghost" disabled={diff.length === 0} onClick={() => fill(original)}>되돌리기</Button>
          <Button variant="primary" disabled={diff.length === 0 || hasErrors} onClick={() => { setSaveError(undefined); setSaved(false); setConfirm(true); }}>
            변경 {diff.length > 0 ? `${diff.length}건 ` : ""}저장
          </Button>
        </>}
      />
      {loadError && <ErrorState message={loadError} onRetry={() => setTick((t) => t + 1)} />}
      {!loadError && !original && <Loading rows={8} />}
      {saved && diff.length === 0 && <div className="mb-3"><Notice tone="ok">정책을 저장했어요.</Notice></div>}
      {original && (
        <div className="grid gap-4 lg:grid-cols-2">
          {GROUPS.map((g) => (
            <Card key={g.title} title={g.title} desc={g.desc}>
              <div className="grid gap-3 sm:grid-cols-2">
                {g.fields.map((d) => {
                  const k = key(d);
                  const changed = diff.some((x) => key(x.d) === k);
                  return (
                    <div key={k}>
                      <label htmlFor={k} className="label flex items-center gap-1.5">
                        {d.label}
                        {changed && <span className="size-1.5 rounded-full bg-saffron" aria-label="변경됨" />}
                      </label>
                      <div className="flex items-center gap-1.5">
                        <input
                          id={k}
                          className={`input text-right tabular-nums ${changed ? "border-saffron-deep bg-butter/30" : ""}`}
                          inputMode="decimal"
                          value={inputs[k] ?? ""}
                          onChange={(e) => setInputs({ ...inputs, [k]: e.target.value })}
                          aria-invalid={!!errors[k]}
                        />
                        <span className="w-6 shrink-0 text-[12px] text-muted">{SUFFIX[d.unit]}</span>
                      </div>
                      {errors[k] ? <p className="mt-1 text-[12px] font-semibold text-ink" role="alert">{errors[k]}</p>
                        : changed ? <p className="help">기존 {show(getAt(original, d.path), d.unit)}</p>
                        : d.help ? <p className="help">{d.help}</p> : null}
                    </div>
                  );
                })}
              </div>
            </Card>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={confirm}
        title="수익 정책을 바꿀까요?"
        confirmLabel="저장"
        busy={busy}
        error={saveError}
        onConfirm={save}
        onClose={() => setConfirm(false)}
      >
        <p className="text-muted">아래 값이 바뀌어요. 크리에이터 정산 금액에 직접 영향을 줘요.</p>
        <TableWrap>
          <table className="tbl">
            <thead><tr><th>구분</th><th>항목</th><th className="num">기존</th><th className="num">변경</th></tr></thead>
            <tbody>
              {diff.map(({ d, before, after }) => (
                <tr key={key(d)}>
                  <td className="whitespace-nowrap text-muted">{ALL.find((x) => key(x) === key(d))?.group}</td>
                  <td>{d.label}</td>
                  <td className="num text-muted line-through">{show(before, d.unit)}</td>
                  <td className="num font-bold">{show(after, d.unit)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      </ConfirmDialog>
    </>
  );
}

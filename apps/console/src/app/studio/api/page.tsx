"use client";
import { useState } from "react";
import type { ApiKeyInfo } from "@sotdam/shared";
import { BusinessOnly } from "@/components/business-only";
import { Bar, DailyBars } from "@/components/charts";
import { Async, Badge, Button, Card, ConfirmDialog, Empty, Field, Modal, MonthPicker, Notice, PageHeader, TableWrap } from "@/components/ui";
import { API_URL, api, errorMessage } from "@/lib/api";
import { startCheckout } from "@/lib/checkout";
import { dateLabel, dateTimeLabel, dayLabel, monthLabel, num, thisMonth, won } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";

const PRO_KRW = 99_000;
/** 데이터 API 주소: API 서버 주소의 /api/v1 대신 /partner/v1 */
const PARTNER_URL = API_URL.replace(/\/api\/v1\/?$/, "") + "/partner/v1";
const PLACEHOLDER_KEY = "sd_live_여기에_내_키";

export default function ApiPage() {
  return <BusinessOnly><DataApi /></BusinessOnly>;
}

function DataApi() {
  const [month, setMonth] = useState(thisMonth());
  const usage = useLoad(() => api.studio.apiUsage(month), [month]);
  const keys = useLoad(() => api.studio.apiKeys(), []);
  const [view, setView] = useState<"chart" | "table">("chart");

  return (
    <>
      <PageHeader title="데이터 API" desc="솥담 재료 사전·영양 분석(무료)과 공개 레시피 데이터(PRO)를 내 서비스에서 불러 쓰는 API예요." actions={<MonthPicker value={month} onChange={setMonth} max={thisMonth()} />} />
      <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
        <Card title={`${monthLabel(month)} 사용량`} actions={
          <div className="flex gap-1" role="tablist" aria-label="보기 방식">
            {(["chart", "table"] as const).map((v) => (
              <button key={v} type="button" role="tab" aria-selected={view === v} onClick={() => setView(v)}
                className={`min-h-9 rounded-full px-3 text-[13px] font-semibold ${view === v ? "bg-ink text-white" : "hover:bg-stone"}`}>{v === "chart" ? "그래프" : "표"}</button>
            ))}
          </div>
        }>
          <Async state={usage} rows={4}>
            {(u) => (
              <div className="space-y-4">
                <div>
                  <div className="mb-1 flex justify-between text-[13px]"><span className="font-semibold">호출 {num(u.calls)} / {num(u.limit)}회</span><span className="text-muted">{u.limit > 0 ? `${Math.min(100, Math.round((u.calls / u.limit) * 100))}%` : ""}</span></div>
                  <Bar value={u.calls} max={u.limit} label={`이번 달 호출 ${num(u.calls)}회, 한도 ${num(u.limit)}회`} height={12} />
                  <p className="help">한도를 넘으면 그 달 말까지 429(RATE_LIMITED)로 막혀요.</p>
                </div>
                {u.byDay.length === 0 || u.byDay.every((d) => d.calls === 0) ? <Empty title="이 달 호출이 없어요" desc="키를 만들고 아래 예시로 첫 호출을 해 보세요." />
                  : view === "chart" ? <DailyBars label="날짜별 호출 수" data={u.byDay.map((d) => ({ date: d.date, value: d.calls }))} format={(n) => `${num(n)}회`} />
                  : (
                    <TableWrap>
                      <table className="tbl"><thead><tr><th>날짜</th><th className="num">호출</th></tr></thead>
                        <tbody>{u.byDay.map((d) => <tr key={d.date}><td>{dayLabel(d.date)}</td><td className="num">{num(d.calls)}</td></tr>)}</tbody>
                      </table>
                    </TableWrap>
                  )}
              </div>
            )}
          </Async>
        </Card>
        <Async state={usage} rows={3}>{(u) => <PlanCard plan={u.plan} until={u.planActiveUntil} price={u.proMonthlyKrw || PRO_KRW} />}</Async>
      </div>

      <div className="mt-4"><Keys state={keys} /></div>
      <div className="mt-4"><Docs /></div>
    </>
  );
}

function PlanCard({ plan, until, price }: { plan: "FREE" | "PRO"; until?: string; price: number }) {
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [done, setDone] = useState<string>();
  const pro = plan === "PRO";

  async function buy() {
    setBusy(true); setError(undefined);
    try {
      const intent = await startCheckout({ kind: "API_PLAN", plan: "PRO" });
      if (intent.status === "DONE") { setConfirm(false); setDone("PRO가 켜졌어요. 새로고침하면 반영돼요."); }
    } catch (e) { setError(errorMessage(e)); }
    finally { setBusy(false); }
  }

  return (
    <Card title="요금제" actions={<Badge tone={pro ? "olive" : "neutral"}>{pro ? "PRO" : "FREE"}</Badge>}>
      <div className="space-y-3 text-[14px]">
        {pro ? <p><b>PRO 사용 중</b>{until && <> · {dateLabel(until)}까지</>}</p> : <p><b>FREE</b> · 월 1,000회, 재료·영양만</p>}
        <ul className="space-y-1 text-[13px] text-muted">
          <li>FREE: 월 1,000회 · 재료 사전·영양 분석</li>
          <li>PRO: 월 {won(price)} · 월 10만 회 · 공개 레시피 데이터 포함</li>
          <li>PRO 공급가의 50%는 레시피를 내보낸 동의 크리에이터에게 배분돼요.</li>
        </ul>
        {done && <Notice tone="ok">{done}</Notice>}
        <Button variant="primary" size="lg" className="w-full" onClick={() => { setError(undefined); setConfirm(true); }}>
          {pro ? `한 달 연장 ${won(price)}` : `PRO로 올리기 ${won(price)}/월`}
        </Button>
      </div>
      <ConfirmDialog open={confirm} title={pro ? "PRO를 한 달 연장할까요?" : "PRO로 올릴까요?"} confirmLabel="결제 페이지로" busy={busy} error={error} onConfirm={buy} onClose={() => setConfirm(false)}
        effects={[`${won(price)}(부가세 포함)을 웹 결제 페이지에서 결제해요. 자동 갱신은 없어요.`, pro ? "지금 끝나는 날 뒤로 1개월이 이어 붙어요." : "결제가 끝나면 바로 한도가 월 10만 회로 늘고 레시피 데이터가 열려요."]} />
    </Card>
  );
}

function Keys({ state }: { state: ReturnType<typeof useLoad<ApiKeyInfo[]>> }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [created, setCreated] = useState<ApiKeyInfo>();
  const [copied, setCopied] = useState(false);
  const [revoking, setRevoking] = useState<ApiKeyInfo>();
  const [revokeBusy, setRevokeBusy] = useState(false);
  const [revokeError, setRevokeError] = useState<string>();

  async function create() {
    setBusy(true); setError(undefined);
    try {
      const k = await api.studio.createApiKey(name.trim() || "기본 키");
      setCreated(k); setCopied(false); setName("");
      state.setData((prev) => [{ ...k, key: undefined }, ...(prev ?? [])]);
    } catch (e) { setError(errorMessage(e)); }
    finally { setBusy(false); }
  }

  async function copy() {
    if (!created?.key) return;
    try { await navigator.clipboard.writeText(created.key); setCopied(true); } catch { setCopied(false); }
  }

  async function revoke() {
    if (!revoking) return;
    setRevokeBusy(true); setRevokeError(undefined);
    try {
      await api.studio.revokeApiKey(revoking.id);
      state.setData((prev) => (prev ?? []).filter((k) => k.id !== revoking.id));
      setRevoking(undefined);
    } catch (e) { setRevokeError(errorMessage(e)); }
    finally { setRevokeBusy(false); }
  }

  return (
    <Card title="API 키" desc="키는 비밀번호처럼 다뤄 주세요. 서버에서만 쓰고, 앱·웹페이지 코드에 넣지 마세요.">
      <div className="mb-4 flex flex-wrap items-end gap-2">
        <Field label="새 키 이름" className="min-w-[220px] flex-1"><input className="input min-h-12" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder="예: 운영 서버" /></Field>
        <Button variant="dark" size="lg" onClick={create} busy={busy}>키 만들기</Button>
      </div>
      {error && <div className="mb-3"><Notice tone="neutral">{error}</Notice></div>}
      <Async state={state} rows={2} empty={(d) => (d.length === 0 ? <Empty title="아직 키가 없어요" /> : null)}>
        {(d) => (
          <TableWrap>
            <table className="tbl">
              <thead><tr><th>이름</th><th>키 앞부분</th><th>만든 날</th><th>마지막 사용</th><th /></tr></thead>
              <tbody>
                {d.map((k) => (
                  <tr key={k.id}>
                    <td className="font-semibold">{k.name}</td>
                    <td><code className="rounded bg-stone px-1.5 py-0.5 text-[12px]">{k.prefix}…</code></td>
                    <td className="text-[13px] text-muted">{dateLabel(k.createdAt)}</td>
                    <td className="text-[13px] text-muted">{k.lastUsedAt ? dateTimeLabel(k.lastUsedAt) : "아직 없음"}</td>
                    <td className="text-right"><Button variant="ghost" className="min-h-12" onClick={() => { setRevokeError(undefined); setRevoking(k); }}>폐기</Button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        )}
      </Async>

      <Modal open={!!created} onClose={() => setCreated(undefined)} title="새 키를 만들었어요" footer={<Button variant="dark" size="lg" onClick={() => setCreated(undefined)}>안전하게 보관했어요</Button>}>
        <div className="space-y-3">
          <Notice tone="info" title="이 키는 지금 한 번만 보여요">창을 닫으면 다시 볼 수 없어요. 잃어버리면 폐기하고 새로 만들어야 해요.</Notice>
          <div className="flex flex-wrap items-center gap-2">
            <code className="min-w-0 flex-1 break-all rounded-[12px] border border-line bg-stone px-3 py-3 text-[13px]">{created?.key ?? "(서버가 키를 돌려주지 않았어요)"}</code>
            <Button variant="outline" size="lg" onClick={copy} disabled={!created?.key}>{copied ? "복사했어요" : "복사"}</Button>
          </div>
        </div>
      </Modal>
      <ConfirmDialog open={!!revoking} title="이 키를 폐기할까요?" danger confirmLabel="폐기" busy={revokeBusy} error={revokeError} onConfirm={revoke} onClose={() => setRevoking(undefined)}
        effects={["이 키로 오는 요청은 바로 401로 막혀요.", "이 키를 쓰는 서버가 있다면 먼저 새 키로 바꿔 주세요.", "되돌릴 수 없어요."]}>
        <p><b>{revoking?.name}</b> <code className="text-[12px]">{revoking?.prefix}…</code></p>
      </ConfirmDialog>
    </Card>
  );
}

const ENDPOINTS: { method: string; path: string; desc: string; plan: string }[] = [
  { method: "GET", path: "/ingredients?q=두부&size=20", desc: "재료 사전 검색(다국어 이름 인식, 최대 50개)", plan: "FREE" },
  { method: "GET", path: "/ingredients/{slug}", desc: "재료 1개: 손질·보관·대체·100g당 영양·제철", plan: "FREE" },
  { method: "POST", path: "/nutrition/analyze", desc: "재료 줄(이름·그램·가정 계량) → 영양·알레르기·식단(최대 100줄)", plan: "FREE" },
  { method: "GET", path: "/recipes?q=김치&size=20", desc: "동의한 크리에이터의 무료 공개 레시피(재료·단계·출처)", plan: "PRO" },
];

function Docs() {
  const curl = `curl -H "X-Api-Key: ${PLACEHOLDER_KEY}" \\\n  "${PARTNER_URL}/ingredients?q=tofu"`;
  const analyze = `curl -X POST -H "X-Api-Key: ${PLACEHOLDER_KEY}" -H "Content-Type: application/json" \\\n  -d '{"lines":[{"name":"두부","grams":300},{"name":"간장","household":"1큰술"}],"servings":2}' \\\n  "${PARTNER_URL}/nutrition/analyze"`;
  return (
    <Card title="사용법" desc={`기본 주소: ${PARTNER_URL} · 인증: X-Api-Key 헤더`}>
      <div className="space-y-4 text-[14px]">
        <TableWrap>
          <table className="tbl">
            <thead><tr><th>요청</th><th>설명</th><th>요금제</th></tr></thead>
            <tbody>
              {ENDPOINTS.map((e) => (
                <tr key={e.path}>
                  <td className="whitespace-nowrap"><code className="text-[12px]"><b>{e.method}</b> {e.path}</code></td>
                  <td className="text-[13px]">{e.desc}</td>
                  <td><Badge tone={e.plan === "PRO" ? "saffron" : "neutral"}>{e.plan}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
        <div>
          <p className="label">예시</p>
          <pre className="overflow-x-auto rounded-[12px] bg-ink p-3 text-[12px] leading-relaxed text-white"><code>{curl}</code></pre>
          <pre className="mt-2 overflow-x-auto rounded-[12px] bg-ink p-3 text-[12px] leading-relaxed text-white"><code>{analyze}</code></pre>
          <p className="help">{PLACEHOLDER_KEY} 자리에 내 키를 넣어 주세요.</p>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <div className="rounded-[14px] border border-line p-3 text-[13px]">
            <p className="font-bold">응답 헤더</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-muted">
              <li><code>X-Api-Plan</code> — FREE 또는 PRO</li>
              <li><code>X-RateLimit-Limit</code> · <code>X-RateLimit-Remaining</code> — 이번 달 한도와 남은 횟수</li>
              <li><code>X-Attribution</code> — 화면에 표시할 출처 문구</li>
            </ul>
            <p className="mt-2 text-muted">오류: 401 키 없음·폐기 · 403 PLAN_REQUIRED(FREE로 레시피 요청) · 429 RATE_LIMITED(월 한도 초과)</p>
          </div>
          <div className="rounded-[14px] border border-ink p-3 text-[13px]">
            <p className="font-bold">출처 표시 의무</p>
            <p className="mt-1">API로 받은 데이터를 보여 주는 화면마다 응답의 <code>attribution</code>(또는 <code>X-Attribution</code>) 문구를 보이게 넣어야 해요. 레시피는 크리에이터 이름과 원문 링크(<code>link</code>)도 함께 보여 주세요.</p>
            <p className="mt-1 text-muted">이용 조건은 응답의 <code>license</code>를 따라 주세요. 영양 수치는 추정치예요.</p>
          </div>
        </div>
      </div>
    </Card>
  );
}

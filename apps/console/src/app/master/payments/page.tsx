"use client";
import { useState } from "react";
import type { CheckoutKind, PaymentIntent } from "@sotdam/shared";
import { Async, Badge, Button, Card, Empty, Field, Modal, Notice, PageHeader, Pager, TableWrap, cx, type Tone } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { dateTimeLabel, won } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";

type Status = PaymentIntent["status"];
type Row = PaymentIntent & { userId: number; paymentKey?: string; method?: string };

const STATUS_LABEL: Record<Status, string> = { READY: "결제 대기", DONE: "결제 완료", FAILED: "실패", CANCELED: "취소", EXPIRED: "만료" };
const STATUS_TONE: Record<Status, Tone> = { READY: "neutral", DONE: "olive", FAILED: "neutral", CANCELED: "ink", EXPIRED: "neutral" };
const KIND_LABEL: Record<CheckoutKind, string> = {
  SUBSCRIPTION: "구독", RECIPE: "단품 레시피", CLASS: "클래스", TIP: "응원", ORDER: "상품 주문", BOOKING: "체험 예약", PARTNER_PRO: "파트너 프로",
  JOB_POST: "채용 공고", HIRING_PLAN: "채용 이용권", TEAM_SEATS: "팀 이용권", API_PLAN: "데이터 API 요금제",
  LIVE: "라이브 강좌", SPONSORSHIP: "브랜드 협찬비",
};
const MODE_LABEL: Record<PaymentIntent["mode"], string> = { INSTANT: "개발 즉시 승인", PAYMENT: "일반 결제", BILLING: "자동결제" };
const FILTERS: (Status | "")[] = ["", "DONE", "READY", "CANCELED", "FAILED", "EXPIRED"];

/** 취소하면 서버가 하는 일(docs/API.md v2: PG 취소 + 원장 역분개 + 수익 회수 + 재고/좌석 복구). */
function cancelEffects(kind: CheckoutKind): string[] {
  const list = [
    "토스페이먼츠에 결제 취소를 요청해 고객에게 전액 환불돼요. (개발 모드 결제는 PG 호출 없이 상태만 바뀌어요.)",
    "원장에 반대 분개를 남겨 매출·부가세·수수료를 되돌려요.",
    "크리에이터·판매자에게 나눠 줄 수익을 회수해요. 이미 지급했다면 다음 정산에서 빼요.",
  ];
  if (kind === "ORDER") list.push("주문한 상품의 재고를 되돌려요.");
  if (kind === "BOOKING") list.push("예약한 체험의 남은 자리를 되돌려요.");
  if (kind === "RECIPE" || kind === "CLASS") list.push("산 레시피·클래스를 더 이상 볼 수 없게 돼요.");
  if (kind === "SUBSCRIPTION") list.push("구독이 끝나고 자동결제가 멈춰요.");
  if (kind === "JOB_POST") list.push("결제로 게시한 채용 공고가 마감돼요.");
  if (kind === "HIRING_PLAN") list.push("채용 이용권 기간이 한 달 줄고, 이용권으로 게시한 공고도 그에 맞춰 마감될 수 있어요.");
  if (kind === "TEAM_SEATS") list.push("그 결제로 늘어난 팀 이용권 기간이 되돌아가요.");
  if (kind === "API_PLAN") list.push("데이터 API PRO 기간이 한 달 줄어요.");
  list.push("구매자에게 '결제 취소' 알림이 가요.");
  return list;
}

export default function PaymentsPage() {
  const [status, setStatus] = useState<Status | "">("");
  const [page, setPage] = useState(0);
  const payments = useLoad(() => api.master.payments({ status: status || undefined, page }), [status, page]);

  const [target, setTarget] = useState<Row>();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [done, setDone] = useState<string>();

  function openCancel(r: Row) {
    setTarget(r); setReason(""); setError(undefined);
  }

  async function confirmCancel() {
    if (!target) return;
    if (reason.trim().length < 2) { setError("취소 사유를 써 주세요."); return; }
    setBusy(true); setError(undefined);
    try {
      const updated = await api.master.cancelPayment(target.orderNo, reason.trim());
      if (payments.data) payments.setData({ ...payments.data, items: payments.data.items.map((p) => (p.orderNo === target.orderNo ? { ...p, ...updated } : p)) });
      setDone(`${target.orderNo} 결제를 취소했어요.`);
      setTarget(undefined);
    } catch (e) { setError(errorMessage(e)); }
    finally { setBusy(false); }
  }

  return (
    <>
      <PageHeader title="결제" desc="웹 결제(토스페이먼츠) 내역이에요. 결제 완료 건은 여기서 취소·환불할 수 있어요." />

      <div className="mb-4 flex flex-wrap gap-1.5" role="radiogroup" aria-label="결제 상태">
        {FILTERS.map((s) => (
          <button
            key={s || "ALL"}
            type="button"
            role="radio"
            aria-checked={status === s}
            onClick={() => { setStatus(s); setPage(0); }}
            className={cx("min-h-12 rounded-full border px-4 text-[14px] font-semibold transition", status === s ? "border-ink bg-ink text-white" : "border-line bg-white hover:bg-stone")}
          >
            {s ? STATUS_LABEL[s] : "전체"}
          </button>
        ))}
      </div>

      {done && <div className="mb-3"><Notice tone="ok">{done}</Notice></div>}

      <Card pad={false}>
        <div className="p-3">
          <Async state={payments} rows={8} empty={(d) => (d.items.length === 0 ? <Empty title="결제 내역이 없어요" desc={status ? `'${STATUS_LABEL[status]}' 상태인 결제가 없어요.` : undefined} /> : null)}>
            {(d) => (
              <>
                <TableWrap>
                  <table className="tbl">
                    <thead>
                      <tr><th>일시</th><th>주문 번호</th><th>상품</th><th>회원</th><th>방식</th><th className="num">금액</th><th>상태</th><th><span className="sr-only">관리</span></th></tr>
                    </thead>
                    <tbody>
                      {d.items.map((p) => (
                        <tr key={p.orderNo}>
                          <td className="whitespace-nowrap text-muted">{dateTimeLabel(p.createdAt)}</td>
                          <td className="whitespace-nowrap font-mono text-[12px]">{p.orderNo}</td>
                          <td>
                            <p className="font-semibold">{p.orderName}</p>
                            <p className="text-[12px] text-muted">{KIND_LABEL[p.kind] ?? p.kind}</p>
                          </td>
                          <td className="whitespace-nowrap tabular-nums">#{p.userId}</td>
                          <td className="whitespace-nowrap text-[13px]">
                            {p.provider === "DEV" ? <Badge>테스트</Badge> : (p.method ?? "토스")}
                            <div className="text-[12px] text-muted">{MODE_LABEL[p.mode]}</div>
                          </td>
                          <td className="num font-semibold">{won(p.amountKrw)}</td>
                          <td>
                            <Badge tone={STATUS_TONE[p.status]}>{STATUS_LABEL[p.status]}</Badge>
                            {p.failReason && <div className="mt-0.5 max-w-[200px] truncate text-[12px] text-muted" title={p.failReason}>{p.failReason}</div>}
                          </td>
                          <td className="text-right">
                            {p.status === "DONE" && <Button size="sm" variant="danger" className="min-h-12" onClick={() => openCancel(p)}>취소·환불</Button>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </TableWrap>
                <Pager page={d.page} size={d.size} total={d.total} onPage={setPage} />
              </>
            )}
          </Async>
        </div>
      </Card>

      <Modal
        open={!!target}
        onClose={() => !busy && setTarget(undefined)}
        title="이 결제를 취소할까요?"
        footer={<>
          <Button variant="ghost" onClick={() => setTarget(undefined)} disabled={busy}>그만두기</Button>
          <Button variant="danger" size="lg" onClick={confirmCancel} busy={busy} disabled={reason.trim().length < 2}>{target ? `${won(target.amountKrw)} 취소·환불` : "취소·환불"}</Button>
        </>}
      >
        {target && (
          <div className="space-y-4 text-[14px] leading-relaxed">
            <div className="rounded-[14px] border border-line p-3">
              <p className="font-bold">{target.orderName}</p>
              <p className="mt-0.5 text-[13px] text-muted">{KIND_LABEL[target.kind]} · 회원 #{target.userId} · {dateTimeLabel(target.createdAt)}</p>
              <p className="mt-1 font-mono text-[12px] text-muted">{target.orderNo}{target.paymentKey && ` · ${target.paymentKey}`}</p>
            </div>
            <div className="rounded-[14px] border border-line p-4">
              <p className="font-bold">누르면 이렇게 돼요</p>
              <ol className="mt-1 list-decimal space-y-1 pl-5 text-[13px]">
                {cancelEffects(target.kind).map((t, i) => <li key={i}>{t}</li>)}
              </ol>
              <p className="mt-2 text-[13px] font-semibold">되돌릴 수 없어요.</p>
            </div>
            <Field label="취소 사유 (꼭 써 주세요)" help="구매자 알림과 원장 메모에 남아요.">
              <textarea className="input min-h-20" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} placeholder="예: 고객 요청 환불, 중복 결제" autoFocus />
            </Field>
            {error && <Notice tone="danger">{error}</Notice>}
          </div>
        )}
      </Modal>
    </>
  );
}

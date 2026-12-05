"use client";
import Link from "next/link";
import { useState } from "react";
import { BusinessOnly } from "@/components/business-only";
import { Async, Badge, Button, Card, Empty, Field, Modal, Notice, PageHeader, TableWrap } from "@/components/ui";
import { api, errorMessage, fieldErrors } from "@/lib/api";
import { dateLabel, num } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";
import { testerStatusLabel, testerStatusTone, todayStr } from "@/lib/v4";

const blank = () => ({ productId: "", title: "", description: "", slots: "10", applyBy: "", reviewBy: "", questions: ["", "", ""] });

export default function TestersPage() {
  return <BusinessOnly><Testers /></BusinessOnly>;
}

function Testers() {
  const list = useLoad(() => api.studio.testerCampaigns(), []);
  const products = useLoad(() => api.studio.products(), []);
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(blank);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [fe, setFe] = useState<Record<string, string>>({});

  const approved = (products.data ?? []).filter((p) => !p.reviewStatus || p.reviewStatus === "APPROVED");

  async function create() {
    setError(undefined); setFe({});
    const questions = f.questions.map((q) => q.trim()).filter(Boolean);
    const slots = Number(f.slots);
    if (!f.productId) { setError("체험할 상품을 골라 주세요."); return; }
    if (!f.title.trim() || !f.description.trim()) { setError("제목과 설명을 입력해 주세요."); return; }
    if (!(slots >= 1 && slots <= 100)) { setError("모집 인원은 1~100명이에요."); return; }
    if (!f.applyBy || f.applyBy < todayStr()) { setError("지원 마감일은 오늘 이후여야 해요."); return; }
    if (!f.reviewBy || f.reviewBy <= f.applyBy) { setError("리뷰 기한은 지원 마감일 뒤여야 해요."); return; }
    if (questions.some((q) => q.length > 200)) { setError("질문은 한 줄 200자까지예요."); return; }
    setBusy(true);
    try {
      const c = await api.studio.createTesterCampaign({
        productId: Number(f.productId), title: f.title.trim(), description: f.description.trim(), slots, applyBy: f.applyBy, reviewBy: f.reviewBy, questions,
      });
      list.setData((prev) => [c, ...(prev ?? [])]);
      setOpen(false); setF(blank());
    } catch (e) { setError(errorMessage(e)); setFe(fieldErrors(e)); }
    finally { setBusy(false); }
  }

  return (
    <>
      <PageHeader
        title="체험단"
        desc="내 상품을 무료로 보내 드리고 솔직한 리뷰를 받아요. 체험단 리뷰에는 '체험단(무상 제공)' 표시가 붙어요."
        actions={<Button variant="primary" size="lg" onClick={() => { setOpen(true); setError(undefined); }}>체험단 열기</Button>}
      />
      <Card pad={false}>
        <Async state={list} empty={(d) => (d.length === 0 ? <div className="p-4"><Empty title="아직 연 체험단이 없어요" desc="입점 심사를 통과한 판매 중 상품으로 열 수 있어요." /></div> : null)}>
          {(d) => (
            <TableWrap>
              <table className="tbl">
                <thead><tr><th>체험단</th><th>상태</th><th className="num">지원 / 모집</th><th>지원 마감</th><th>리뷰 기한</th><th /></tr></thead>
                <tbody>
                  {d.map((c) => (
                    <tr key={c.id}>
                      <td><div className="flex items-center gap-3">
                        {c.product.imageUrl ? <img src={c.product.imageUrl} alt="" className="size-10 rounded-[10px] bg-stone object-cover" /> : <span className="size-10 rounded-[10px] bg-stone" aria-hidden />}
                        <div className="min-w-0">
                          <Link href={`/studio/testers/${c.id}`} className="block truncate font-semibold underline-offset-2 hover:underline">{c.title}</Link>
                          <p className="truncate text-[12px] text-muted">{c.product.title}</p>
                        </div>
                      </div></td>
                      <td><Badge tone={testerStatusTone[c.status]}>{testerStatusLabel[c.status]}</Badge></td>
                      <td className="num">{num(c.applicants)} / {num(c.slots)}</td>
                      <td className="whitespace-nowrap text-[13px]">{dateLabel(c.applyBy)}</td>
                      <td className="whitespace-nowrap text-[13px]">{dateLabel(c.reviewBy)}</td>
                      <td><Link href={`/studio/testers/${c.id}`} className="inline-flex min-h-12 items-center whitespace-nowrap rounded-full px-3 text-[13px] font-semibold hover:bg-stone">지원자 보기 →</Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          )}
        </Async>
      </Card>

      <Modal wide open={open} onClose={() => setOpen(false)} title="체험단 열기" footer={<>
        <Button variant="ghost" className="min-h-12" onClick={() => setOpen(false)}>취소</Button>
        <Button variant="dark" size="lg" onClick={create} busy={busy}>열기</Button>
      </>}>
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="상품" className="sm:col-span-2" error={fe.productId}
              help={products.error ? "상품 목록을 불러오지 못했어요." : approved.length === 0 && products.data ? "입점 심사를 통과한 상품이 아직 없어요." : "입점 심사를 통과한 판매 중 상품만 고를 수 있어요."}>
              <select className="input" value={f.productId} onChange={(e) => setF({ ...f, productId: e.target.value })}>
                <option value="">상품을 골라 주세요</option>
                {approved.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
              </select>
            </Field>
            <Field label="제목" className="sm:col-span-2" error={fe.title}><input className="input" maxLength={120} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="예: 햇누룩 체험단 10분 모집" /></Field>
            <Field label="설명" className="sm:col-span-2" error={fe.description} help="무엇을 보내 드리고, 리뷰에 무엇을 담아 주면 좋은지 적어 주세요.">
              <textarea className="input min-h-24" maxLength={2000} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
            </Field>
            <Field label="모집 인원" error={fe.slots} help="1~100명"><input className="input" type="number" min={1} max={100} value={f.slots} onChange={(e) => setF({ ...f, slots: e.target.value })} /></Field>
            <div />
            <Field label="지원 마감일" error={fe.applyBy}><input className="input" type="date" min={todayStr()} value={f.applyBy} onChange={(e) => setF({ ...f, applyBy: e.target.value })} /></Field>
            <Field label="리뷰 기한" error={fe.reviewBy}><input className="input" type="date" min={f.applyBy || todayStr()} value={f.reviewBy} onChange={(e) => setF({ ...f, reviewBy: e.target.value })} /></Field>
          </div>
          <fieldset className="space-y-2">
            <legend className="label">지원할 때 받을 질문(선택, 3개까지)</legend>
            {f.questions.map((q, i) => (
              <input key={i} className="input" maxLength={200} value={q} aria-label={`질문 ${i + 1}`} placeholder={i === 0 ? "예: 집에서 막걸리를 빚어 본 적이 있나요?" : `질문 ${i + 1}`}
                onChange={(e) => setF({ ...f, questions: f.questions.map((x, j) => (j === i ? e.target.value : x)) })} />
            ))}
            <p className="help">연락처·주소처럼 개인을 알아볼 수 있는 내용은 묻지 마세요. 배송지는 선정된 분만 따로 입력해요.</p>
          </fieldset>
          {error && <Notice tone="neutral">{error}</Notice>}
        </div>
      </Modal>
    </>
  );
}

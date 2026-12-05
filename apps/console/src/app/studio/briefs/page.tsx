"use client";
import Link from "next/link";
import { useState } from "react";
import { categoryLabel, type Category, type SponsorBrief } from "@sotdam/shared";
import { BusinessOnly } from "@/components/business-only";
import { Async, Badge, Button, Card, ConfirmDialog, Empty, Field, Modal, Notice, PageHeader, TableWrap } from "@/components/ui";
import { rowBtn } from "@/components/v4";
import { api, errorMessage, fieldErrors } from "@/lib/api";
import { dateLabel, num, won } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";
import { briefStatusLabel, briefStatusTone, splitList, SPONSOR_CREATOR_SHARE, todayStr } from "@/lib/v4";

const blank = () => ({ title: "", description: "", productId: "", category: "" as Category | "", feeKrw: "300000", slots: "3", applyBy: "", deliverBy: "", requirements: "" });

export default function BriefsPage() {
  return <BusinessOnly><Briefs /></BusinessOnly>;
}

function Briefs() {
  const list = useLoad(() => api.studio.briefs(), []);
  const products = useLoad(() => api.studio.products(), []);
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(blank);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [fe, setFe] = useState<Record<string, string>>({});
  const [closing, setClosing] = useState<SponsorBrief>();
  const [closeErr, setCloseErr] = useState<string>();

  const fee = Number(f.feeKrw) || 0;
  const slots = Number(f.slots) || 0;

  async function create() {
    setError(undefined); setFe({});
    const reqs = splitList(f.requirements);
    if (!f.title.trim() || !f.description.trim()) { setError("제목과 설명을 입력해 주세요."); return; }
    if (fee < 10_000 || fee > 50_000_000) { setError("협찬비는 1명당 10,000원~50,000,000원이에요."); return; }
    if (slots < 1 || slots > 50) { setError("모집 인원은 1~50명이에요."); return; }
    if (!f.applyBy || f.applyBy < todayStr()) { setError("지원 마감일은 오늘 이후여야 해요."); return; }
    if (!f.deliverBy || f.deliverBy < f.applyBy) { setError("제출 기한은 지원 마감일 이후여야 해요."); return; }
    if (reqs.length > 10 || reqs.some((r) => r.length > 200)) { setError("요구 사항은 10개, 한 줄 200자까지예요."); return; }
    setBusy(true);
    try {
      const b = await api.studio.createBrief({
        title: f.title.trim(), description: f.description.trim(), productId: f.productId ? Number(f.productId) : undefined,
        category: f.category || undefined, feeKrw: fee, slots, applyBy: f.applyBy, deliverBy: f.deliverBy, requirements: reqs,
      });
      list.setData((prev) => [b, ...(prev ?? [])]);
      setOpen(false); setF(blank());
    } catch (e) { setError(errorMessage(e)); setFe(fieldErrors(e)); }
    finally { setBusy(false); }
  }

  async function doClose() {
    if (!closing) return;
    setBusy(true); setCloseErr(undefined);
    try {
      const b = await api.studio.closeBrief(closing.id);
      list.setData((prev) => (prev ?? []).map((x) => (x.id === b.id ? b : x)));
      setClosing(undefined);
    } catch (e) { setCloseErr(errorMessage(e)); } finally { setBusy(false); }
  }

  return (
    <>
      <PageHeader
        title="협찬 공고"
        desc="크리에이터에게 내 상품·주제로 레시피를 부탁해요. 협찬 레시피에는 항상 '광고 · 브랜드 협찬' 표시가 붙어요."
        actions={<Button variant="primary" size="lg" onClick={() => { setOpen(true); setError(undefined); }}>공고 올리기</Button>}
      />
      <Notice tone="info" title="비용은 수락한 크리에이터만큼">
        지원자를 수락할 때 그 1명의 협찬비를 결제해요. 협찬비 중 {Math.round(SPONSOR_CREATOR_SHARE * 100)}%는 크리에이터에게, {100 - Math.round(SPONSOR_CREATOR_SHARE * 100)}%는 플랫폼 수수료예요.
        기한 안에 레시피가 제출되지 않으면 자동으로 환불돼요.
      </Notice>
      <div className="mt-4" />
      <Card pad={false}>
        <Async state={list} empty={(d) => (d.length === 0 ? <div className="p-4"><Empty title="아직 올린 공고가 없어요" /></div> : null)}>
          {(d) => (
            <TableWrap>
              <table className="tbl">
                <thead><tr><th>공고</th><th>상태</th><th className="num">협찬비(1명)</th><th className="num">수락 / 모집</th><th>지원 마감</th><th>제출 기한</th><th className="text-right">관리</th></tr></thead>
                <tbody>
                  {d.map((b) => (
                    <tr key={b.id}>
                      <td>
                        <Link href={`/studio/briefs/${b.id}`} className="block font-semibold underline-offset-2 hover:underline">{b.title}</Link>
                        <p className="text-[12px] text-muted">{b.product?.title ?? (b.category ? categoryLabel[b.category] : "주제 자유")}</p>
                      </td>
                      <td><Badge tone={briefStatusTone[b.status]}>{briefStatusLabel[b.status]}</Badge></td>
                      <td className="num">{won(b.feeKrw)}</td>
                      <td className="num">{num(b.acceptedCount)} / {num(b.slots)}</td>
                      <td className="whitespace-nowrap text-[13px]">{dateLabel(b.applyBy)}</td>
                      <td className="whitespace-nowrap text-[13px]">{dateLabel(b.deliverBy)}</td>
                      <td className="text-right">
                        <div className="flex justify-end gap-1">
                          <Link href={`/studio/briefs/${b.id}`} className="inline-flex min-h-12 items-center whitespace-nowrap rounded-full px-3 text-[13px] font-semibold hover:bg-stone">지원자 보기 →</Link>
                          {b.status === "OPEN" && <Button className={rowBtn} variant="danger" onClick={() => { setClosing(b); setCloseErr(undefined); }}>마감</Button>}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          )}
        </Async>
      </Card>

      <Modal wide open={open} onClose={() => setOpen(false)} title="협찬 공고 올리기" footer={<>
        <Button variant="ghost" className="min-h-12" onClick={() => setOpen(false)}>취소</Button>
        <Button variant="dark" size="lg" onClick={create} busy={busy}>공고 올리기</Button>
      </>}>
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="제목" className="sm:col-span-2" error={fe.title}><input className="input" maxLength={120} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="예: 우리 누룩으로 만드는 첫 막걸리 레시피" /></Field>
            <Field label="설명" className="sm:col-span-2" error={fe.description} help="어떤 레시피를 원하는지, 상품을 어떻게 보내 드리는지 적어 주세요.">
              <textarea className="input min-h-24" maxLength={2000} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
            </Field>
            <Field label="협찬 상품(선택)" help={products.error ? "상품 목록을 불러오지 못했어요." : undefined}>
              <select className="input" value={f.productId} onChange={(e) => setF({ ...f, productId: e.target.value })}>
                <option value="">선택 안 함</option>
                {(products.data ?? []).map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
              </select>
            </Field>
            <Field label="분류(선택)">
              <select className="input" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value as Category | "" })}>
                <option value="">전체</option>
                {(Object.keys(categoryLabel) as Category[]).map((c) => <option key={c} value={c}>{categoryLabel[c]}</option>)}
              </select>
            </Field>
            <Field label="협찬비(1명당, 원, 부가세 포함)" error={fe.feeKrw}
              help={fee > 0 ? `크리에이터 몫 ${won(Math.round(fee * SPONSOR_CREATOR_SHARE))}(85%) · 플랫폼 ${won(fee - Math.round(fee * SPONSOR_CREATOR_SHARE))}(15%)` : "10,000원~50,000,000원"}>
              <input className="input" type="number" min={10000} step={10000} value={f.feeKrw} onChange={(e) => setF({ ...f, feeKrw: e.target.value })} />
            </Field>
            <Field label="모집 인원" error={fe.slots} help={fee > 0 && slots > 0 ? `모두 수락하면 최대 ${won(fee * slots)}` : "1~50명"}>
              <input className="input" type="number" min={1} max={50} value={f.slots} onChange={(e) => setF({ ...f, slots: e.target.value })} />
            </Field>
            <Field label="지원 마감일" error={fe.applyBy}><input className="input" type="date" min={todayStr()} value={f.applyBy} onChange={(e) => setF({ ...f, applyBy: e.target.value })} /></Field>
            <Field label="레시피 제출 기한" error={fe.deliverBy}><input className="input" type="date" min={f.applyBy || todayStr()} value={f.deliverBy} onChange={(e) => setF({ ...f, deliverBy: e.target.value })} /></Field>
            <Field label="요구 사항" className="sm:col-span-2" error={fe.requirements} help="한 줄에 하나씩, 10개까지. 예: 완성 사진 1장 이상">
              <textarea className="input min-h-20" value={f.requirements} onChange={(e) => setF({ ...f, requirements: e.target.value })} />
            </Field>
          </div>
          {error && <Notice tone="neutral">{error}</Notice>}
        </div>
      </Modal>

      <ConfirmDialog
        open={!!closing}
        title="이 공고를 마감할까요?"
        confirmLabel="마감"
        danger
        busy={busy}
        error={closeErr}
        onConfirm={doClose}
        onClose={() => setClosing(undefined)}
        effects={["새 지원을 받지 않아요.", "이미 수락·결제한 협찬은 그대로 진행돼요.", "마감한 공고는 다시 열 수 없어요."]}
      >
        <p><b>{closing?.title}</b> · 수락 {num(closing?.acceptedCount)} / {num(closing?.slots)}명</p>
      </ConfirmDialog>
    </>
  );
}

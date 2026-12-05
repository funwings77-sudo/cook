"use client";
import Link from "next/link";
import { useState } from "react";
import { categoryLabel, type BillingModel, type Category, type Placement } from "@sotdam/shared";
import { BusinessOnly } from "@/components/business-only";
import { Async, Badge, Button, Card, Empty, Field, Modal, Notice, PageHeader, TableWrap } from "@/components/ui";
import { FileUpload } from "@/components/upload";
import { api, errorMessage, fieldErrors } from "@/lib/api";
import { billingLabel, campaignStatusLabel, campaignStatusTone, dateLabel, num, pct, placementLabel, won } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";

export default function CampaignsPage() {
  return <BusinessOnly><Campaigns /></BusinessOnly>;
}

const today = () => new Date().toISOString().slice(0, 10);
const blank = {
  name: "", placement: "FEED" as Placement, billing: "CPC" as BillingModel, dailyBudgetKrw: "30000", totalBudgetKrw: "300000",
  startDate: today(), endDate: "", title: "", imageUrl: "", landingRecipeId: "", landingProductId: "", targetCategory: "" as Category | "",
};

function Campaigns() {
  const list = useLoad(() => api.studio.campaigns(), []);
  const products = useLoad(() => api.studio.products(), []);
  const recipes = useLoad(() => api.studio.recipes(), []);
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(blank);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [fe, setFe] = useState<Record<string, string>>({});

  async function create() {
    setError(undefined); setFe({});
    const daily = Number(f.dailyBudgetKrw) || 0, total = Number(f.totalBudgetKrw) || 0;
    if (!f.name.trim() || !f.title.trim() || !f.imageUrl.trim()) { setError("캠페인 이름, 광고 문구, 이미지를 입력해 주세요."); return; }
    if (!f.startDate || !f.endDate || f.endDate < f.startDate) { setError("시작일과 종료일을 확인해 주세요."); return; }
    if (daily <= 0 || total < daily) { setError("일 예산은 0보다 크고, 총 예산은 일 예산 이상이어야 해요."); return; }
    if (!f.landingRecipeId && !f.landingProductId) { setError("연결할 레시피나 상품을 하나 골라 주세요."); return; }
    setBusy(true);
    try {
      const c = await api.studio.createCampaign({
        name: f.name.trim(), placement: f.placement, billing: f.billing, dailyBudgetKrw: daily, totalBudgetKrw: total,
        startDate: f.startDate, endDate: f.endDate, title: f.title.trim(), imageUrl: f.imageUrl.trim(),
        landingRecipeId: f.landingRecipeId ? Number(f.landingRecipeId) : undefined,
        landingProductId: f.landingProductId ? Number(f.landingProductId) : undefined,
        targetCategory: f.targetCategory || undefined,
      });
      list.setData((prev) => [c, ...(prev ?? [])]);
      setOpen(false); setF(blank);
    } catch (e) { setError(errorMessage(e)); setFe(fieldErrors(e)); }
    finally { setBusy(false); }
  }

  return (
    <>
      <PageHeader
        title="광고 캠페인"
        desc="요리하려는 순간에 맞는 재료·도구를 보여 줘요. 모든 광고에는 '광고' 표시가 붙고, 무료 회원에게만, 요리 모드에서는 절대 나오지 않아요."
        actions={<Button variant="primary" onClick={() => setOpen(true)}>캠페인 만들기</Button>}
      />
      <Card pad={false}>
        <Async state={list} empty={(d) => (d.length === 0 ? <div className="p-4"><Empty title="아직 캠페인이 없어요" desc="만든 캠페인은 운영팀 심사 후 집행돼요." /></div> : null)}>
          {(d) => (
            <TableWrap>
              <table className="tbl">
                <thead>
                  <tr><th>캠페인</th><th>상태</th><th>위치·과금</th><th>기간</th><th className="num">노출</th><th className="num">클릭</th><th className="num">CTR</th><th className="num">요리 완료</th><th className="num">집행액 / 총 예산</th><th className="num">요리 1회당 비용</th><th /></tr>
                </thead>
                <tbody>
                  {d.map((c) => (
                    <tr key={c.id}>
                      <td><div className="flex items-center gap-3">
                        {c.imageUrl ? <img src={c.imageUrl} alt="" className="size-10 rounded-[10px] bg-stone object-cover" /> : <span className="size-10 rounded-[10px] bg-stone" />}
                        <div className="min-w-0"><Link href={`/studio/campaigns/${c.id}`} className="block truncate font-semibold underline-offset-2 hover:underline">{c.name}</Link><p className="truncate text-[12px] text-muted">{c.title}</p></div>
                      </div></td>
                      <td><Badge tone={campaignStatusTone[c.status]}>{campaignStatusLabel[c.status]}</Badge></td>
                      <td className="whitespace-nowrap text-[13px]">{placementLabel[c.placement]}<br /><span className="text-muted">{c.billing}</span></td>
                      <td className="whitespace-nowrap text-[13px] text-muted">{dateLabel(c.startDate)}<br />~ {dateLabel(c.endDate)}</td>
                      <td className="num">{num(c.impressions)}</td>
                      <td className="num">{num(c.clicks)}</td>
                      <td className="num">{c.impressions > 0 ? pct(c.clicks / c.impressions, 2) : "–"}</td>
                      <td className="num">{num(c.cooks)}</td>
                      <td className="num">{won(c.spentKrw)}<br /><span className="text-[12px] text-muted">/ {won(c.totalBudgetKrw)}</span></td>
                      <td className="num">{c.cooks > 0 ? won(c.spentKrw / c.cooks) : "–"}</td>
                      <td><Link href={`/studio/campaigns/${c.id}`} className="inline-flex min-h-12 items-center whitespace-nowrap rounded-full px-3 text-[13px] font-semibold hover:bg-stone">성과 보기 →</Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          )}
        </Async>
      </Card>

      <Modal wide open={open} onClose={() => setOpen(false)} title="캠페인 만들기" footer={<>
        <Button variant="ghost" onClick={() => setOpen(false)}>취소</Button>
        <Button variant="dark" onClick={create} busy={busy}>심사 요청</Button>
      </>}>
        <div className="space-y-4">
          <Notice tone="info">
            만든 캠페인은 운영팀 심사(보통 1영업일)를 거쳐 집행돼요. 광고는 무료 회원 화면에만, 피드 6장당 최대 1개, 항상 &apos;광고&apos; 표시와 함께 나오고
            <b> 요리 모드에는 절대 나오지 않아요.</b> 술 광고는 성인 인증 회원에게만 보여요.
          </Notice>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="캠페인 이름(내부용)" className="sm:col-span-2" error={fe.name}><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
            <Field label="노출 위치">
              <select className="input" value={f.placement} onChange={(e) => setF({ ...f, placement: e.target.value as Placement })}>
                {(Object.keys(placementLabel) as Placement[]).map((p) => <option key={p} value={p}>{placementLabel[p]}</option>)}
              </select>
            </Field>
            <Field label="과금 방식" help="요리 완료당은 실제로 요리를 끝낸 경우에만 과금돼요.">
              <select className="input" value={f.billing} onChange={(e) => setF({ ...f, billing: e.target.value as BillingModel })}>
                {(Object.keys(billingLabel) as BillingModel[]).map((b) => <option key={b} value={b}>{billingLabel[b]}</option>)}
              </select>
            </Field>
            <Field label="일 예산(원)" error={fe.dailyBudgetKrw}><input className="input" type="number" min={0} step={1000} value={f.dailyBudgetKrw} onChange={(e) => setF({ ...f, dailyBudgetKrw: e.target.value })} /></Field>
            <Field label="총 예산(원)" error={fe.totalBudgetKrw}><input className="input" type="number" min={0} step={10000} value={f.totalBudgetKrw} onChange={(e) => setF({ ...f, totalBudgetKrw: e.target.value })} /></Field>
            <Field label="시작일" error={fe.startDate}><input className="input" type="date" min={today()} value={f.startDate} onChange={(e) => setF({ ...f, startDate: e.target.value })} /></Field>
            <Field label="종료일" error={fe.endDate}><input className="input" type="date" min={f.startDate || today()} value={f.endDate} onChange={(e) => setF({ ...f, endDate: e.target.value })} /></Field>
            <Field label="광고 문구" className="sm:col-span-2" error={fe.title} help="과장 없이 한 문장. '최고', '1위' 같은 표현은 반려돼요.">
              <input className="input" maxLength={40} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
            </Field>
            <Field label="광고 이미지" className="sm:col-span-2" error={fe.imageUrl}>
              <FileUpload purpose="CAMPAIGN" label="광고 이미지" value={f.imageUrl} onChange={(url) => setF((prev) => ({ ...prev, imageUrl: url }))} />
            </Field>
            <Field label="연결 레시피" help={recipes.error ? "레시피 목록을 불러오지 못했어요." : undefined}>
              <select className="input" value={f.landingRecipeId} onChange={(e) => setF({ ...f, landingRecipeId: e.target.value })}>
                <option value="">선택 안 함</option>
                {(recipes.data ?? []).map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}
              </select>
            </Field>
            <Field label="연결 상품" help={products.error ? "상품 목록을 불러오지 못했어요." : undefined}>
              <select className="input" value={f.landingProductId} onChange={(e) => setF({ ...f, landingProductId: e.target.value })}>
                <option value="">선택 안 함</option>
                {(products.data ?? []).map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
              </select>
            </Field>
            <Field label="대상 분류">
              <select className="input" value={f.targetCategory} onChange={(e) => setF({ ...f, targetCategory: e.target.value as Category | "" })}>
                <option value="">전체</option>
                {(Object.keys(categoryLabel) as Category[]).map((c) => <option key={c} value={c}>{categoryLabel[c]}</option>)}
              </select>
            </Field>
          </div>
          {error && <Notice tone="neutral">{error}</Notice>}
        </div>
      </Modal>
    </>
  );
}

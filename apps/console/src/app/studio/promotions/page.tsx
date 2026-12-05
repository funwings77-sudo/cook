"use client";
import Link from "next/link";
import { useState } from "react";
import type { Promotion } from "@sotdam/shared";
import { BusinessOnly } from "@/components/business-only";
import { Async, Badge, Button, Card, ConfirmDialog, Empty, Field, Modal, Notice, PageHeader, TableWrap } from "@/components/ui";
import { AdLabel, rowBtn } from "@/components/v4";
import { api, errorMessage, fieldErrors } from "@/lib/api";
import { dateLabel, num, won } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";
import { PROMO_FEE_RATE, promoStatusLabel, promoStatusTone, todayStr } from "@/lib/v4";

type Row = Promotion & { quantity: number };
const blank = () => ({ productId: "", title: "", discountKrw: "1000", minQty: "1", quantity: "100", startsAt: todayStr(), endsAt: "" });

export default function PromotionsPage() {
  return <BusinessOnly><Promotions /></BusinessOnly>;
}

function Promotions() {
  const list = useLoad(() => api.studio.promotions(), []);
  const products = useLoad(() => api.studio.products(), []);
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(blank);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [fe, setFe] = useState<Record<string, string>>({});
  const [toggle, setToggle] = useState<Row>();
  const [toggleErr, setToggleErr] = useState<string>();

  const approved = (products.data ?? []).filter((p) => !p.reviewStatus || p.reviewStatus === "APPROVED");
  const product = approved.find((p) => String(p.id) === f.productId);
  const discount = Number(f.discountKrw) || 0;

  async function create() {
    setError(undefined); setFe({});
    if (!product) { setError("쿠폰을 낼 상품을 골라 주세요."); return; }
    if (!f.title.trim()) { setError("쿠폰 이름을 입력해 주세요."); return; }
    if (discount < 500 || discount >= product.priceKrw) { setError(`할인액은 500원 이상, 상품 가격(${won(product.priceKrw)})보다 작아야 해요.`); return; }
    if (!(Number(f.minQty) >= 1 && Number(f.minQty) <= 99)) { setError("최소 수량은 1~99개예요."); return; }
    if (!(Number(f.quantity) >= 1 && Number(f.quantity) <= 100000)) { setError("쿠폰 수량은 1~100,000장이에요."); return; }
    if (!f.startsAt || !f.endsAt || f.endsAt < f.startsAt) { setError("시작일과 종료일을 확인해 주세요."); return; }
    if ((new Date(f.endsAt).getTime() - new Date(f.startsAt).getTime()) / 86400000 > 92) { setError("쿠폰 기간은 최대 3개월이에요."); return; }
    setBusy(true);
    try {
      const p = await api.studio.createPromotion({
        productId: product.id, title: f.title.trim(), discountKrw: discount, minQty: Number(f.minQty), quantity: Number(f.quantity),
        startsAt: f.startsAt, endsAt: f.endsAt, // 날짜만 보내면 서버가 한국 시간 하루 시작·끝으로 맞춤
      });
      list.setData((prev) => [{ ...p, quantity: Number(f.quantity) }, ...(prev ?? [])]);
      setOpen(false); setF(blank());
    } catch (e) { setError(errorMessage(e)); setFe(fieldErrors(e)); }
    finally { setBusy(false); }
  }

  async function doToggle() {
    if (!toggle) return;
    setBusy(true); setToggleErr(undefined);
    try {
      const p = await api.studio.pausePromotion(toggle.id, toggle.status === "ACTIVE");
      list.setData((prev) => (prev ?? []).map((x) => (x.id === p.id ? { ...x, ...p } : x)));
      setToggle(undefined);
    } catch (e) { setToggleErr(errorMessage(e)); } finally { setBusy(false); }
  }

  return (
    <>
      <PageHeader
        title="판촉 쿠폰"
        desc="내 상품에 할인 쿠폰을 내요. 레시피 재료 담기와 상품 화면에 '광고' 표시와 함께 보이고, 운영팀 심사 뒤 시작돼요."
        actions={<Button variant="primary" size="lg" onClick={() => { setOpen(true); setError(undefined); }}>쿠폰 만들기</Button>}
      />
      <Notice tone="info" title="비용은 쓰인 만큼만">사용된 주문 금액의 {Math.round(PROMO_FEE_RATE * 100)}%가 성과 수수료로 정산에서 빠져요. 쿠폰을 받기만 하고 쓰지 않으면 비용이 없어요.</Notice>
      <div className="mt-4" />
      <Card pad={false}>
        <Async state={list} empty={(d) => (d.length === 0 ? <div className="p-4"><Empty title="아직 낸 쿠폰이 없어요" desc="입점 심사를 통과한 상품에 쿠폰을 낼 수 있어요." /></div> : null)}>
          {(d) => (
            <TableWrap>
              <table className="tbl">
                <thead><tr><th>쿠폰</th><th>상태</th><th className="num">할인</th><th className="num">남은 수량</th><th>기간</th><th className="text-right">관리</th></tr></thead>
                <tbody>
                  {d.map((p) => (
                    <tr key={p.id}>
                      <td><div className="flex items-center gap-3">
                        {p.product.imageUrl ? <img src={p.product.imageUrl} alt="" className="size-10 rounded-[10px] bg-stone object-cover" /> : <span className="size-10 rounded-[10px] bg-stone" aria-hidden />}
                        <div className="min-w-0">
                          <p className="flex items-center gap-1.5 font-semibold"><AdLabel /><span className="truncate">{p.title}</span></p>
                          <p className="truncate text-[12px] text-muted">{p.product.title}</p>
                        </div>
                      </div></td>
                      <td><Badge tone={promoStatusTone[p.status]}>{promoStatusLabel[p.status]}</Badge></td>
                      <td className="num whitespace-nowrap">{won(p.discountKrw)}{p.minQty > 1 && <><br /><span className="text-[12px] text-muted">{p.minQty}개 이상</span></>}</td>
                      <td className="num">{num(p.remaining)}<span className="text-muted"> / {num(p.quantity)}</span></td>
                      <td className="whitespace-nowrap text-[13px] text-muted">{dateLabel(p.startsAt)}<br />~ {dateLabel(p.endsAt)}</td>
                      <td className="text-right">
                        <div className="flex justify-end gap-1">
                          {(p.status === "ACTIVE" || p.status === "PAUSED") && (
                            <Button className={rowBtn} variant="outline" onClick={() => { setToggle(p); setToggleErr(undefined); }}>{p.status === "ACTIVE" ? "멈추기" : "다시 시작"}</Button>
                          )}
                          <Link href={`/studio/promotions/${p.id}`} className="inline-flex min-h-12 items-center whitespace-nowrap rounded-full px-3 text-[13px] font-semibold hover:bg-stone">성과 보기 →</Link>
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

      <Modal wide open={open} onClose={() => setOpen(false)} title="쿠폰 만들기" footer={<>
        <Button variant="ghost" className="min-h-12" onClick={() => setOpen(false)}>취소</Button>
        <Button variant="dark" size="lg" onClick={create} busy={busy}>심사 요청</Button>
      </>}>
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="상품" className="sm:col-span-2" error={fe.productId}
              help={products.error ? "상품 목록을 불러오지 못했어요." : approved.length === 0 && products.data ? "입점 심사를 통과한 상품이 아직 없어요." : "입점 심사를 통과한 내 상품만 고를 수 있어요."}>
              <select className="input" value={f.productId} onChange={(e) => setF({ ...f, productId: e.target.value })}>
                <option value="">상품을 골라 주세요</option>
                {approved.map((p) => <option key={p.id} value={p.id}>{p.title} ({won(p.priceKrw)})</option>)}
              </select>
            </Field>
            <Field label="쿠폰 이름" className="sm:col-span-2" error={fe.title} help="예: 누룩 2,000원 할인">
              <input className="input" maxLength={60} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
            </Field>
            <Field label="할인액(원)" error={fe.discountKrw} help={product ? `상품 가격 ${won(product.priceKrw)}보다 작게` : "500원 이상"}>
              <input className="input" type="number" min={500} step={100} value={f.discountKrw} onChange={(e) => setF({ ...f, discountKrw: e.target.value })} />
            </Field>
            <Field label="최소 구매 수량" error={fe.minQty}><input className="input" type="number" min={1} max={99} value={f.minQty} onChange={(e) => setF({ ...f, minQty: e.target.value })} /></Field>
            <Field label="쿠폰 수량(장)" error={fe.quantity} help="1인 1장, 다 나가면 끝나요."><input className="input" type="number" min={1} value={f.quantity} onChange={(e) => setF({ ...f, quantity: e.target.value })} /></Field>
            <div />
            <Field label="시작일" error={fe.startsAt}><input className="input" type="date" min={todayStr()} value={f.startsAt} onChange={(e) => setF({ ...f, startsAt: e.target.value })} /></Field>
            <Field label="종료일" error={fe.endsAt}><input className="input" type="date" min={f.startsAt || todayStr()} value={f.endsAt} onChange={(e) => setF({ ...f, endsAt: e.target.value })} /></Field>
          </div>
          <Notice tone="info">
            사용된 주문 금액의 5%가 성과 수수료로 정산에서 빠져요.
            {product && discount > 0 && <> 예: {won(product.priceKrw)} 상품 1개에 쓰이면 할인 {won(discount)}, 수수료 약 {won(Math.round((product.priceKrw - discount) * PROMO_FEE_RATE))}.</>}
          </Notice>
          {error && <Notice tone="neutral">{error}</Notice>}
        </div>
      </Modal>

      <ConfirmDialog
        open={!!toggle}
        title={toggle?.status === "ACTIVE" ? "쿠폰을 멈출까요?" : "쿠폰을 다시 시작할까요?"}
        confirmLabel={toggle?.status === "ACTIVE" ? "멈추기" : "다시 시작"}
        busy={busy}
        error={toggleErr}
        onConfirm={doToggle}
        onClose={() => setToggle(undefined)}
        effects={toggle?.status === "ACTIVE"
          ? ["새로 받을 수 없게 돼요.", "이미 받은 쿠폰은 기간 안에 그대로 쓸 수 있어요."]
          : ["남은 수량만큼 다시 받을 수 있게 돼요."]}
      >
        <p><b>{toggle?.title}</b> · 남은 {num(toggle?.remaining)}장</p>
      </ConfirmDialog>
    </>
  );
}

"use client";
import Link from "next/link";
import { useState } from "react";
import type { Product, ProductCategory } from "@sotdam/shared";
import { BusinessOnly } from "@/components/business-only";
import { Async, Badge, Button, Card, Empty, Field, Modal, Notice, PageHeader, TableWrap, Toggle } from "@/components/ui";
import { FileUpload } from "@/components/upload";
import { per100g, ProductInfoModal } from "@/components/product-info";
import { api, errorMessage, fieldErrors } from "@/lib/api";
import { allergenLabel, DEFAULT_RATES, num, pct, productCategoryLabel, won } from "@/lib/format";
import { useStudio } from "@/lib/studio";
import { useLoad } from "@/lib/useLoad";
import { productReviewLabel, productReviewTone, splitList } from "@/lib/v4";

const CATS = Object.keys(productCategoryLabel) as ProductCategory[];
const blank = { title: "", imageUrl: "", priceKrw: "", category: "FOOD" as ProductCategory, adultOnly: false, stock: "100" };

export default function ProductsPage() {
  return <BusinessOnly><Products /></BusinessOnly>;
}

function Products() {
  const { settings } = useStudio();
  const list = useLoad(() => api.studio.products(), []);
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(blank);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [fe, setFe] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<Product>();
  const [extrasOf, setExtrasOf] = useState<Product>();

  const liquor = f.category === "TRADITIONAL_LIQUOR";
  const missingLicense = liquor && !settings?.liquorLicense;
  const rate = (c: ProductCategory) => Math.max(0, DEFAULT_RATES.commissionRate[c] - (settings?.partnerPro ? DEFAULT_RATES.partnerProDiscount : 0));
  const price = Number(f.priceKrw) || 0;

  async function create() {
    setError(undefined); setFe({});
    if (!f.title.trim() || price <= 0) { setError("상품 이름과 가격을 입력해 주세요."); return; }
    if (missingLicense) { setError("전통주를 판매하려면 설정에서 주류 통신판매 자격을 먼저 등록해 주세요."); return; }
    setBusy(true);
    try {
      const p = await api.studio.createProduct({
        title: f.title.trim(), imageUrl: f.imageUrl.trim(), priceKrw: price, category: f.category,
        adultOnly: liquor ? true : f.adultOnly, stock: Number(f.stock) || 0,
      });
      list.setData((prev) => [p, ...(prev ?? [])]);
      setOpen(false); setF(blank);
    } catch (e) { setError(errorMessage(e)); setFe(fieldErrors(e)); }
    finally { setBusy(false); }
  }

  return (
    <>
      <PageHeader
        title="상품"
        desc="레시피 재료 담기와 상품 목록에 노출돼요. 새 상품은 운영팀 입점 심사를 통과한 뒤 마켓에 보여요. 판매 수수료를 뺀 금액이 정산돼요."
        actions={<Button variant="primary" onClick={() => setOpen(true)}>상품 등록</Button>}
      />
      <Card title="카테고리별 판매 수수료" desc={settings?.partnerPro ? "파트너 프로 적용 중(−2%p)" : "파트너 프로면 각 −2%p"} className="mb-4">
        <div className="flex flex-wrap gap-2">
          {CATS.map((c) => <Badge key={c} tone="neutral">{productCategoryLabel[c]} {pct(rate(c))}</Badge>)}
        </div>
        <p className="help mt-2">레시피를 보고 {DEFAULT_RATES.attributionWindowDays}일 안에 구매가 일어나면 플랫폼 수수료의 {pct(DEFAULT_RATES.attributionShare)}가 그 레시피 크리에이터에게 가요(판매자 정산액은 그대로).</p>
      </Card>
      <Card pad={false}>
        <Async state={list} empty={(d) => (d.length === 0 ? <div className="p-4"><Empty title="등록한 상품이 없어요" /></div> : null)}>
          {(d: Product[]) => (
            <TableWrap>
              <table className="tbl">
                <thead><tr><th>상품</th><th>카테고리</th><th className="num">가격</th><th className="num">수수료</th><th className="num">재고</th><th className="num">100g당</th><th>판매 대상</th><th>입점 심사</th><th /></tr></thead>
                <tbody>
                  {d.map((p) => (
                    <tr key={p.id}>
                      <td><div className="flex items-center gap-3">
                        {p.imageUrl ? <img src={p.imageUrl} alt="" className="size-10 rounded-[10px] bg-stone object-cover" /> : <span className="size-10 rounded-[10px] bg-stone" />}
                        <span className="min-w-0">
                          <span className="block font-semibold">{p.title}</span>
                          <span className="block text-[12px] text-muted">
                            {p.netGrams ? `${num(p.netGrams)}g` : "내용량 없음"}
                            {p.ingredientSlug && ` · 재료 ${p.ingredientSlug}`}
                            {p.allergens?.length ? ` · ${p.allergens.map((a) => allergenLabel[a] ?? a).join(", ")}` : ""}
                            {p.barcode && ` · 바코드 ${p.barcode}`}
                            {p.tools?.length ? ` · 도구 ${p.tools.join(", ")}` : ""}
                          </span>
                        </span>
                      </div></td>
                      <td>{productCategoryLabel[p.category]}</td>
                      <td className="num">{won(p.priceKrw)}</td>
                      <td className="num text-muted">{pct(rate(p.category))}</td>
                      <td className="num">{p.stock <= 0 ? <Badge>품절</Badge> : num(p.stock)}</td>
                      <td className="num">{per100g(p) != null ? won(per100g(p)!) : <span className="text-muted">–</span>}</td>
                      <td>{p.adultOnly ? <Badge tone="tomato">성인만</Badge> : <span className="text-muted">전체</span>}</td>
                      <td>{p.reviewStatus ? <Badge tone={productReviewTone[p.reviewStatus]}>{productReviewLabel[p.reviewStatus]}</Badge> : <span className="text-muted">–</span>}</td>
                      <td><div className="flex gap-1">
                        <Button variant="outline" className="min-h-12 whitespace-nowrap" onClick={() => setEditing(p)}>상품 정보</Button>
                        <Button variant="outline" className="min-h-12 whitespace-nowrap" onClick={() => setExtrasOf(p)}>바코드·도구</Button>
                      </div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          )}
        </Async>
      </Card>

      {extrasOf && <ExtrasModal product={extrasOf} onClose={() => setExtrasOf(undefined)}
        onSaved={(p) => { list.setData((prev) => (prev ?? []).map((x) => (x.id === p.id ? { ...x, ...p } : x))); setExtrasOf(undefined); }} />}

      <ProductInfoModal product={editing} onClose={() => setEditing(undefined)}
        onSaved={(p) => { list.setData((prev) => (prev ?? []).map((x) => (x.id === p.id ? { ...x, ...p } : x))); setEditing(undefined); }} />

      <Modal open={open} onClose={() => setOpen(false)} title="상품 등록" footer={<>
        <Button variant="ghost" onClick={() => setOpen(false)}>취소</Button>
        <Button variant="dark" onClick={create} busy={busy} disabled={missingLicense}>등록</Button>
      </>}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="상품 이름" className="sm:col-span-2" error={fe.title}><input className="input" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
          <Field label="상품 사진" className="sm:col-span-2" error={fe.imageUrl}><FileUpload purpose="PRODUCT" label="상품 사진" value={f.imageUrl} onChange={(url) => setF((prev) => ({ ...prev, imageUrl: url }))} /></Field>
          <Field label="카테고리">
            <select className="input" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value as ProductCategory })}>
              {CATS.map((c) => <option key={c} value={c}>{productCategoryLabel[c]} (수수료 {pct(rate(c))})</option>)}
            </select>
          </Field>
          <Field label="재고" error={fe.stock}><input className="input" type="number" min={0} value={f.stock} onChange={(e) => setF({ ...f, stock: e.target.value })} /></Field>
          <Field label="판매가(원, 부가세 포함)" className="sm:col-span-2" error={fe.priceKrw}
            help={price > 0 ? `수수료 ${won(price * rate(f.category))} · 예상 정산 ${won(price - price * rate(f.category))} (결제 1건 기준)` : undefined}>
            <input className="input" type="number" min={0} step={100} value={f.priceKrw} onChange={(e) => setF({ ...f, priceKrw: e.target.value })} />
          </Field>
          <div className="sm:col-span-2">
            <Toggle checked={liquor || f.adultOnly} disabled={liquor} onChange={(v) => setF({ ...f, adultOnly: v })} label="성인 인증 회원에게만 판매"
              desc={liquor ? "전통주는 항상 성인 인증 회원에게만 판매돼요." : undefined} />
          </div>
        </div>
        {missingLicense && (
          <div className="mt-3">
            <Notice tone="danger" title="주류 통신판매 자격이 없어요">
              전통주는 자격이 확인된 판매자만 올릴 수 있어요. <Link href="/studio/settings" className="font-semibold underline">설정에서 등록하기</Link>
            </Notice>
          </div>
        )}
        {error && <div className="mt-3"><Notice tone="neutral">{error}</Notice></div>}
      </Modal>
    </>
  );
}

/** v4 바코드(숫자 8~14자리, 마켓 상품 안에서만 찾음) · 주방용품 도구 이름(레시피 도구와 연결) */
function ExtrasModal({ product, onClose, onSaved }: { product: Product; onClose: () => void; onSaved: (p: Product) => void }) {
  const [barcode, setBarcode] = useState(product.barcode ?? "");
  const [tools, setTools] = useState((product.tools ?? []).join(", "));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const code = barcode.trim();
  const codeErr = code && !/^\d{8,14}$/.test(code) ? "바코드는 숫자 8~14자리예요." : undefined;
  const kitchen = product.category === "KITCHENWARE" || product.category === "APPLIANCE";

  async function save() {
    setError(undefined);
    const list = splitList(tools);
    if (codeErr) { setError(codeErr); return; }
    if (list.length > 10 || list.some((t) => t.length > 30)) { setError("도구는 10개, 한 개 30자까지예요."); return; }
    setBusy(true);
    try { onSaved(await api.studio.updateProductExtras(product.id, { barcode: code, tools: list })); }
    catch (e) { setError(errorMessage(e)); }
    finally { setBusy(false); }
  }

  return (
    <Modal open onClose={onClose} title={`바코드·도구 · ${product.title}`} footer={<>
      <Button variant="ghost" className="min-h-12" onClick={onClose}>취소</Button>
      <Button variant="dark" size="lg" onClick={save} busy={busy}>저장</Button>
    </>}>
      <div className="space-y-3">
        <Field label="바코드" error={codeErr} help="상품 포장의 숫자(8~14자리). 앱에서 바코드를 찍으면 마켓 안에서 이 상품을 찾아요. 비우면 지워요.">
          <input className="input" inputMode="numeric" maxLength={14} value={barcode} onChange={(e) => setBarcode(e.target.value.replace(/[^0-9]/g, ""))} />
        </Field>
        <Field label="어떤 도구인가요?" help={kitchen ? "쉼표로 구분, 10개까지. 예: 무쇠팬, 발효 항아리 — 같은 도구가 필요한 레시피에 추천돼요." : "주방용품·가전일 때 쓰는 칸이에요. 쉼표로 구분, 10개까지."}>
          <input className="input" value={tools} onChange={(e) => setTools(e.target.value)} placeholder="예: 무쇠팬" />
        </Field>
        {error && <Notice tone="neutral">{error}</Notice>}
      </div>
    </Modal>
  );
}

"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { ShoppingItem, ShoppingList } from "@sotdam/shared";
import { pantryHas, won, t } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/hooks";
import { useCheckout } from "@/lib/checkout";
import { readCart, writeCart } from "@/lib/storage";
import { AISLES, aisleLabel } from "@/lib/labels";
import { Screen, SecondaryButton, PrimaryButton, inputCls } from "@/components/ui";
import { SplitView } from "@/components/SplitView";
import { ConfirmCard } from "@/components/Cards";
import { EmptyState, ErrorState, LoginPrompt, Skeleton } from "@/components/states";
import { ActionError, EstimateTag, PageHead, useAction, useToast } from "@/components/v3ui";
import { CheckIcon, XIcon } from "@/components/Icons";
import { useCouponPicker } from "@/components/v4ui";

export function ShoppingClient() {
  const { user, ready } = useAuth();
  if (!ready) return <Screen><Skeleton className="h-64" /></Screen>;
  if (!user) {
    return (
      <Screen className="max-w-3xl">
        <PageHead title={t("장보기")} soft={t("레시피 재료를")} strong={t("한 번에 장 봐요")} sub={t("레시피에서 담은 재료를 매대별로 모아 보여 줘요.")} />
        <div className="mt-6"><LoginPrompt what={t("레시피 재료를 장보기 목록에 모을 수 있어요")} next="/shopping" /></div>
      </Screen>
    );
  }
  return <Signed />;
}

function Signed() {
  const { user } = useAuth();
  const q = useAsync(() => api.shopping.get(), [user?.id]);
  const [list, setList] = useState<ShoppingList | null>(null);
  const act = useAction();
  const toast = useToast();
  const [undo, setUndo] = useState<{ name: string; amount?: string } | null>(null);
  const [confirmPantry, setConfirmPantry] = useState(false);
  // 내 냉장고: 이미 있는 재료는 표시하고 한 번에 뺄 수 있게(못 불러오면 표시만 안 한다)
  const pantryQ = useAsync(() => api.pantry.get(), [user?.id]);
  const pantry = pantryQ.data ?? [];
  useEffect(() => { if (q.data) setList(q.data); }, [q.data]);
  useEffect(() => { if (!undo) return; const tm = setTimeout(() => setUndo(null), 5000); return () => clearTimeout(tm); }, [undo]);

  const items = list?.items ?? [];
  const checked = items.filter((i) => i.checked);
  const inFridge = items.filter((i) => !i.checked && pantryHas(i.name, pantry));
  const groups = AISLES.map((a) => ({ a, list: items.filter((i) => i.aisle === a) })).filter((g) => g.list.length);

  async function apply(fn: () => Promise<ShoppingList>) {
    const res = await act.run(fn);
    if (res) setList(res);
    return res;
  }
  async function toggle(it: ShoppingItem) {
    setList((l) => (l ? { ...l, items: l.items.map((x) => (x.id === it.id ? { ...x, checked: !x.checked } : x)) } : l));
    const res = await apply(() => api.shopping.update(it.id, { checked: !it.checked }));
    if (!res) setList((l) => (l ? { ...l, items: l.items.map((x) => (x.id === it.id ? it : x)) } : l));
  }
  async function remove(it: ShoppingItem) {
    const res = await apply(() => api.shopping.remove(it.id));
    if (res) setUndo({ name: it.name, amount: it.amount });
  }
  async function removeInFridge() {
    const targets = inFridge;
    let last: ShoppingList | null = null;
    for (const it of targets) {
      const r = await act.run(() => api.shopping.remove(it.id));
      if (!r) break;
      last = r;
    }
    if (last) { setList(last); toast.show(t("냉장고에 있는 {n}개를 뺐어요", { n: targets.length })); }
  }
  async function restore() {
    if (!undo) return;
    const u = undo; setUndo(null);
    await apply(() => api.shopping.add(u));
  }

  return (
    <Screen>
      <PageHead title={t("장보기")} soft={t("레시피 재료를")} strong={t("한 번에 장 봐요")} sub={t("같은 재료는 합쳐 두었어요. 산 것은 눌러서 체크해요.")} />
      <div className="mt-5">
        <SplitView paneLabel={t("합계와 마켓")} pane={<Pane list={list} onChange={setList} />}>
          <AddForm onAdd={(b) => apply(() => api.shopping.add(b))} busy={act.busy} />
          <ActionError className="mt-3" error={act.error} />
          {q.loading && !list ? <Skeleton className="mt-4 h-72" /> : q.error && !list ? <div className="mt-4"><ErrorState error={q.error} onRetry={q.reload} /></div>
            : !items.length ? (
              <div className="mt-4"><EmptyState emoji="🛒" title={t("장보기 목록이 비어 있어요")} body={t("레시피에서 ‘장보기에 담기’를 누르면 필요한 재료가 매대별로 모여요.")}
                action={<SecondaryButton href="/search">{t("레시피 찾기")}</SecondaryButton>} /></div>
            ) : (
              <>
                {inFridge.length > 0 && (
                  <div className="mt-4 flex items-center gap-3 rounded-[20px] bg-sd-brand-weak px-4 py-3">
                    <p className="min-w-0 flex-1 text-[14px]">{t("{n}개는 냉장고에 이미 있어요: {items}", { n: inFridge.length, items: inFridge.slice(0, 3).map((i) => i.name).join(", ") + (inFridge.length > 3 ? " " + t("등") : "") })}</p>
                    <button type="button" disabled={act.busy} onClick={removeInFridge} className="min-h-11 shrink-0 rounded-[14px] bg-sd-brand-solid px-4 text-[14px] font-bold text-sd-fg-on-brand disabled:opacity-50">{t("목록에서 빼기")}</button>
                  </div>
                )}
                <div className="mt-5 space-y-5">
                  {groups.map(({ a, list: g }) => (
                    <section key={a} aria-label={aisleLabel[a]}>
                      <h2 className="mb-1 text-[19px] font-semibold leading-[27px] tracking-[-0.6px]">{aisleLabel[a]} <span className="text-[14px] font-medium text-muted">{g.length}</span></h2>
                      <ul className="divide-y divide-line border-b border-line">
                        {g.map((it) => <Row key={it.id} it={it} have={!it.checked && pantryHas(it.name, pantry)} onToggle={() => toggle(it)} onRemove={() => remove(it)}
                          onSave={(b) => apply(() => api.shopping.update(it.id, b))} />)}
                      </ul>
                    </section>
                  ))}
                </div>
                {checked.length > 0 && (
                  <div className="mt-5 grid gap-2">
                    <SecondaryButton onClick={() => setConfirmPantry(true)}>{t("산 것 {n}개 냉장고로 옮기기", { n: checked.length })}</SecondaryButton>
                    <SecondaryButton onClick={async () => { const r = await apply(() => api.shopping.clearChecked()); if (r) toast.show(t("산 것 {n}개를 지웠어요", { n: checked.length })); }}>{t("산 것 지우기")}</SecondaryButton>
                  </div>
                )}
              </>
            )}
        </SplitView>
      </div>
      <ConfirmCard open={confirmPantry} title={t("냉장고로 옮길까요?")} confirmLabel={t("옮기기")} accent={false} busy={act.busy}
        points={[t("체크한 {n}개({items})를 ‘가진 재료’에 넣어요.", { n: checked.length, items: checked.slice(0, 4).map((i) => i.name).join(", ") + (checked.length > 4 ? " " + t("등") : "") }), t("장보기 목록에서는 지워요."), t("가진 재료로 레시피를 찾을 때 바로 쓰여요.")]}
        onCancel={() => setConfirmPantry(false)}
        onConfirm={async () => { const r = await apply(() => api.shopping.checkedToPantry()); setConfirmPantry(false); if (r) toast.show(t("냉장고(가진 재료)로 옮겼어요")); }} />
      {undo && (
        <div className="in-col fixed bottom-[100px] z-40 px-4">
          <div role="status" className="anim-fade flex items-center justify-between gap-3 rounded-[17px] bg-sage py-1 pl-5 pr-3 text-on-sage">
            <span className="text-[15px]">{t("{name}을(를) 지웠어요", { name: undo.name })}</span>
            <button type="button" onClick={restore} className="min-h-12 px-2 font-bold underline">{t("되돌리기")}</button>
          </div>
        </div>
      )}
      {toast.node}
    </Screen>
  );
}

function AddForm({ onAdd, busy }: { onAdd: (b: { name: string; amount?: string }) => Promise<unknown>; busy: boolean }) {
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const n = name.trim();
    if (!n) return;
    const r = await onAdd({ name: n, amount: amount.trim() || undefined });
    if (r) { setName(""); setAmount(""); }
  }
  return (
    <form onSubmit={submit} className="flex gap-2">
      <label className="flex-1"><span className="sr-only">{t("사야 할 것")}</span><input className={inputCls} value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder={t("사야 할 것 (예: 두부)")} /></label>
      <label className="w-24"><span className="sr-only">{t("양")}</span><input className={inputCls} value={amount} maxLength={20} onChange={(e) => setAmount(e.target.value)} placeholder={t("양")} /></label>
      <SecondaryButton type="submit" disabled={busy || !name.trim()} className="!h-[54px]">{t("넣기")}</SecondaryButton>
    </form>
  );
}

function Row({ it, have, onToggle, onRemove, onSave }: { it: ShoppingItem; have?: boolean; onToggle: () => void; onRemove: () => void; onSave: (b: { name?: string; amount?: string }) => Promise<unknown> }) {
  const [edit, setEdit] = useState(false);
  const [name, setName] = useState(it.name);
  const [amount, setAmount] = useState(it.amount ?? "");
  if (edit) {
    return (
      <li className="py-2">
        <form className="flex flex-wrap gap-2 px-2" onSubmit={async (e) => { e.preventDefault(); const r = await onSave({ name: name.trim() || it.name, amount: amount.trim() }); if (r) setEdit(false); }}>
          <label className="min-w-32 flex-1"><span className="sr-only">{t("이름")}</span><input className={`${inputCls} h-12`} value={name} onChange={(e) => setName(e.target.value)} /></label>
          <label className="w-24"><span className="sr-only">{t("양")}</span><input className={`${inputCls} h-12`} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={t("양")} /></label>
          <button type="submit" className="h-12 rounded-[14px] bg-sage px-4 font-bold text-on-sage">{t("저장")}</button>
          <button type="button" onClick={() => setEdit(false)} className="h-12 px-3 font-bold text-muted">{t("취소")}</button>
        </form>
      </li>
    );
  }
  return (
    <li className="flex items-center gap-1 py-1">
      <button type="button" aria-pressed={it.checked} aria-label={it.checked ? t("{name} 안 산 것으로", { name: it.name }) : t("{name} 샀어요", { name: it.name })} onClick={onToggle} className="-ml-3 flex h-12 w-12 shrink-0 items-center justify-center">
        <span className={`flex h-[25px] w-[25px] items-center justify-center rounded-[8px] ${it.checked ? "bg-sage text-on-sage" : "border-[1.5px] border-[#c9c5bc]"}`}>{it.checked && <CheckIcon size={14} strokeWidth={3} />}</span>
      </button>
      <button type="button" onClick={() => setEdit(true)} className={`min-h-12 min-w-0 flex-1 py-1 text-left ${it.checked ? "text-muted line-through" : ""}`} aria-label={t("{name} 고치기", { name: it.name })}>
        <span className="block text-[16px]">{it.name}{it.amount && <span className="ml-1.5 text-[14px] text-muted">{it.amount}</span>}{it.grams ? <span className="ml-1 text-[13px] text-muted">({it.grams}g)</span> : null}{have && <span className="ml-2 rounded-[9px] bg-sd-brand-weak px-2 py-0.5 align-middle text-[13px] font-semibold text-sd-fg-brand">{t("냉장고에 있어요")}</span>}</span>
        {(it.recipes.length > 0 || it.product) && (
          <span className="block truncate text-[13px] text-muted">
            {it.recipes.map((r) => r.title).join(", ")}{it.product ? (it.recipes.length ? ", " : "") + t("마켓: {title} {price}", { title: it.product.title, price: won(it.product.priceKrw) }) : ""}
          </span>
        )}
      </button>
      {it.estPriceKrw !== undefined && <span className="shrink-0 text-[13px] text-muted">{won(it.estPriceKrw)}</span>}
      <button type="button" aria-label={t("{name} 지우기", { name: it.name })} onClick={onRemove} className="flex h-12 w-12 shrink-0 items-center justify-center text-muted"><XIcon size={18} /></button>
    </li>
  );
}

/** 오른쪽 패널: 예상 합계 + 마켓에서 사기 */
function Pane({ list, onChange }: { list: ShoppingList | null; onChange: (l: ShoppingList) => void }) {
  const { user } = useAuth();
  const checkout = useCheckout();
  const act = useAction();
  const [lines, setLines] = useState<{ productId: number; qty: number; title: string; priceKrw: number }[] | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const items = list?.items ?? [];
  const left = items.filter((i) => !i.checked).length;

  async function loadCart() {
    setMsg(null);
    const res = await act.run(() => api.shopping.cartItems());
    if (!res) return;
    if (!res.length) { setMsg(t("마켓 상품이 연결된 재료가 없어요.")); return; }
    const byId = new Map(items.filter((i) => i.product).map((i) => [i.product!.id, i.product!]));
    setLines(res.map((r) => ({ ...r, title: byId.get(r.productId)?.title ?? t("상품 {id}", { id: r.productId }), priceKrw: byId.get(r.productId)?.priceKrw ?? 0 })));
    setConfirm(true);
  }
  function toCart() {
    if (!lines) return;
    const cur = readCart();
    for (const l of lines) {
      const f = cur.find((c) => c.productId === l.productId);
      if (f) f.qty += l.qty; else cur.push({ productId: l.productId, qty: l.qty, title: l.title, priceKrw: l.priceKrw });
    }
    writeCart(cur);
  }
  const total = (lines ?? []).reduce((s, l) => s + l.qty * l.priceKrw, 0);
  const coupons = useCouponPicker(lines ?? [], !!user && confirm && !!lines?.length);
  const pay = Math.max(0, total - coupons.discount);

  return (
    <div className="space-y-4">
      <section className="card p-[18px]">
        <p className="text-[14px] text-muted">{t("남은 재료 {n}개", { n: left })}</p>
        <p className="mt-1 flex items-center gap-2 text-[24px] font-extrabold">{won(list?.estTotalKrw ?? 0)} <EstimateTag /></p>
        <p className="text-[13px] text-muted">{t("시장 평균가로 셈한 예상 금액이에요.")}</p>
      </section>
      <section className="card p-[18px]">
        <h2 className="font-extrabold">{t("마켓에서 사기")}</h2>
        <p className="mt-1 text-[14px] text-muted">{t("마켓 상품이 연결된 재료를 장바구니에 한 번에 담아요.")}</p>
        <div className="mt-3"><PrimaryButton onClick={loadCart} disabled={act.busy || !items.length}>{act.busy ? t("확인하는 중…") : t("마켓에서 사기")}</PrimaryButton></div>
        {msg && <p role="status" className="mt-2 text-[14px]">{msg}</p>}
        <ActionError className="mt-2" error={act.error} />
        {checkout.error && <p role="alert" className="mt-2 font-semibold">{checkout.error}</p>}
      </section>
      <ConfirmCard open={confirm} title={t("이 상품으로 주문할까요?")} confirmLabel={t("{price} 주문하기", { price: won(pay) })} busy={checkout.busy}
        points={[
          ...(lines ?? []).slice(0, 5).map((l) => `${l.title} × ${l.qty}, ${won(l.priceKrw * l.qty)}`),
          ...((lines?.length ?? 0) > 5 ? [t("그 밖에 {n}개", { n: (lines?.length ?? 0) - 5 })] : []),
          ...(coupons.node ? [coupons.node] : []),
          ...(coupons.discount ? [t("쿠폰 할인 −{price} (최종 금액은 결제 페이지에서 확인해요)", { price: won(coupons.discount) })] : []),
          t("결제 페이지에서 한 번 더 확인해요. 배송비는 판매자 안내를 따라요."),
        ]}
        onCancel={() => setConfirm(false)}
        onConfirm={async () => {
          if (!lines) return;
          await checkout.start({ kind: "ORDER", items: lines.map((l) => ({ productId: l.productId, qty: l.qty })), couponIds: coupons.couponIds.length ? coupons.couponIds : undefined }, {
            loggedIn: !!user, onDone: () => { setConfirm(false); coupons.reset(); setMsg(t("주문했어요. 산 재료는 체크해 두세요.")); void api.shopping.get().then(onChange, () => undefined); },
          });
        }} />
      {lines && <p className="text-[14px]"><button type="button" onClick={() => { toCart(); setMsg(t("장바구니에 담았어요.")); }} className="min-h-12 font-semibold underline">{t("대신 장바구니에 담기")}</button>, <Link href="/shop" className="font-semibold underline">{t("장바구니 보기")}</Link></p>}
    </div>
  );
}

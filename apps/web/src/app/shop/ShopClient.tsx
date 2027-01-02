"use client";

import { useEffect, useState } from "react";
import type { Product, ProductCategory } from "@sotdam/shared";
import { won, t, localized } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync, useStorageTick } from "@/lib/hooks";
import { useCheckout } from "@/lib/checkout";
import { clearCart, readCart, writeCart, type CartLine } from "@/lib/storage";
import { Cover } from "@/components/Cover";
import { Sheet } from "@/components/Sheet";
import { Chip, Headline, IconCircle, Note, PrimaryButton, Screen, TopBar } from "@/components/ui";
import { CardGridSkeleton, EmptyState, ErrorState } from "@/components/states";
import { CartIcon, MinusIcon, PlusIcon, XIcon } from "@/components/Icons";
import { Stars, useCouponPicker } from "@/components/v4ui";
import Link from "next/link";

const catLabel: Record<ProductCategory, string> = localized({ FOOD: "식재료", MEALKIT: "밀키트", KITCHENWARE: "주방 도구", APPLIANCE: "가전", TRADITIONAL_LIQUOR: "전통주" });

function useCart() {
  const tick = useStorageTick();
  const [lines, setLines] = useState<CartLine[]>([]);
  useEffect(() => setLines(readCart()), [tick]);
  const set = (next: CartLine[]) => { setLines(next.filter((l) => l.qty > 0)); writeCart(next); };
  return {
    lines,
    add: (p: Product) => {
      const cur = readCart();
      const found = cur.find((l) => l.productId === p.id);
      set(found ? cur.map((l) => (l.productId === p.id ? { ...l, qty: Math.min(p.stock || 99, l.qty + 1) } : l))
        : [...cur, { productId: p.id, qty: 1, title: p.title, priceKrw: p.priceKrw, imageUrl: p.imageUrl, stock: p.stock }]);
    },
    setQty: (id: number, qty: number) => set(readCart().map((l) => (l.productId === id ? { ...l, qty } : l))),
    clear: () => { clearCart(); setLines([]); },
  };
}

export function ShopClient() {
  const { user, ready } = useAuth();
  const q = useAsync(() => api.commerce.products(), [user?.id], ready);
  const [cat, setCat] = useState<ProductCategory | null>(null);
  // 판촉 쿠폰이 걸린 상품 표시(한 번만 받아 온다, 실패하면 표시 없이)
  const promos = useAsync(() => api.promotions.list(), [user?.id], ready);
  const promoProducts = new Set((promos.data ?? []).filter((x) => x.status === "ACTIVE" && x.remaining > 0).map((x) => x.product.id));
  const cart = useCart();
  const [cartOpen, setCartOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  useEffect(() => { if (!toast) return; const tm = setTimeout(() => setToast(null), 2500); return () => clearTimeout(tm); }, [toast]);
  // 성인 전용 상품(전통주)은 성인 확인을 한 사람에게만 보인다.
  const visible = (q.data ?? []).filter((p) => !p.adultOnly || user?.adultVerified);
  const cats = [...new Set(visible.map((p) => p.category))];
  const list = cat ? visible.filter((p) => p.category === cat) : visible;
  const count = cart.lines.reduce((n, l) => n + l.qty, 0);
  const total = cart.lines.reduce((n, l) => n + l.qty * l.priceKrw, 0);

  return (
    <Screen>
      <TopBar title={t("마켓")} right={count > 0 ? <IconCircle label={t("장바구니 {n}개", { n: count })} onClick={() => setCartOpen(true)} dot><CartIcon size={20} /></IconCircle> : undefined} />
      <Headline className="mt-2" soft={t("레시피에 쓰는")} strong={t("재료와 도구")} />
      <p className="mt-1.5 text-[15px] leading-[23px] text-muted">{t("레시피에 쓰는 재료와 도구를 골라요.")}</p>
      <div className="mt-4">
        <>
          {cats.length > 1 && (
            <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5">
              <Chip selected={cat === null} onClick={() => setCat(null)}>{t("모두")}</Chip>
              {cats.map((c) => <Chip key={c} selected={cat === c} onClick={() => setCat(c)}>{catLabel[c]}</Chip>)}
            </div>
          )}
          <div className="mt-5">
            {q.loading || !ready ? <CardGridSkeleton /> : q.error ? <ErrorState error={q.error} onRetry={q.reload} />
              : !list.length ? <EmptyState emoji="🧺" title={t("아직 상품이 없어요")} />
              : <div className="grid grid-cols-2 gap-2">{list.map((p) => (
                  <ProductCard key={p.id} p={p} coupon={promoProducts.has(p.id)} inCart={cart.lines.find((l) => l.productId === p.id)?.qty ?? 0} onAdd={() => { cart.add(p); setToast(t("장바구니에 담았어요, {title}", { title: p.title })); }} />
                ))}</div>}
          </div>
          <Note icon="box">{t("상품은 각 판매자가 팔고 배송해요. 전통주는 성인 확인 후 법에서 정한 방법으로만 팔아요.")}</Note>
        </>
      </div>

      {/* 좁은 화면: 장바구니 막대 → 시트 */}
      {count > 0 && (
        <div className="in-col fixed bottom-[88px] z-30 px-4">
          <button type="button" onClick={() => setCartOpen(true)} className="anim-fade flex min-h-14 w-full items-center justify-between rounded-[17px] bg-sage px-6 font-bold text-on-sage">
            <span>{t("장바구니 {n}개", { n: count })}</span><span>{won(total)}</span>
          </button>
        </div>
      )}
      <Sheet open={cartOpen} onClose={() => setCartOpen(false)} title={t("장바구니")}><CartPanel cart={cart} bare /></Sheet>
      {toast && <div className="in-col pointer-events-none fixed bottom-[164px] z-40 flex justify-center px-4"><div role="status" className="anim-fade w-fit rounded-[14px] bg-sd-brand-weak px-5 py-3 text-[15px] font-semibold text-[#80590a]">{toast}</div></div>}
    </Screen>
  );
}

function CartPanel({ cart, bare }: { cart: ReturnType<typeof useCart>; bare?: boolean }) {
  const { user } = useAuth();
  const checkout = useCheckout();
  const [msg, setMsg] = useState<string | null>(null);
  const total = cart.lines.reduce((n, l) => n + l.qty * l.priceKrw, 0);
  const coupons = useCouponPicker(cart.lines, !!user && cart.lines.length > 0);

  async function order() {
    setMsg(null);
    // 재고·성인 여부·쿠폰 조건은 서버가 checkout에서 먼저 검사하고 최종 금액을 셈한다.
    await checkout.start({ kind: "ORDER", items: cart.lines.map((l) => ({ productId: l.productId, qty: l.qty })), couponIds: coupons.couponIds.length ? coupons.couponIds : undefined }, {
      loggedIn: !!user,
      onDone: (intent) => { cart.clear(); coupons.reset(); setMsg(t("주문했어요, {price}", { price: won(intent.amountKrw) })); },
    });
  }

  return (
    <section className={bare ? "" : "rounded-[24px] border border-line p-[18px]"}>
      {!bare && <h2 className="text-[19px] font-semibold leading-[27px] tracking-[-0.6px]">{t("장바구니")}</h2>}
      {!cart.lines.length ? (
        <p className="mt-2 text-[15px] text-muted">{msg ?? t("담은 상품이 없어요. ‘담기’를 눌러 골라요.")}</p>
      ) : (
        <>
          <ul className="mt-3 divide-y divide-line">
            {cart.lines.map((l) => (
              <li key={l.productId} className="flex items-center gap-3 py-3">
                <span className="h-12 w-12 shrink-0 overflow-hidden rounded-[10px]"><Cover src={l.imageUrl} alt="" iconSize={18} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold">{l.title}</span>
                  <span className="block text-[13px] text-muted">{won(l.priceKrw * l.qty)}</span>
                </span>
                <span className="flex items-center">
                  <button type="button" aria-label={t("{title} 하나 빼기", { title: l.title })} onClick={() => cart.setQty(l.productId, l.qty - 1)} className="flex h-12 w-10 items-center justify-center">{l.qty <= 1 ? <XIcon size={16} /> : <MinusIcon size={16} />}</button>
                  <span className="w-6 text-center font-bold" aria-live="polite">{l.qty}</span>
                  <button type="button" aria-label={t("{title} 하나 더", { title: l.title })} disabled={!!l.stock && l.qty >= l.stock} onClick={() => cart.setQty(l.productId, l.qty + 1)} className="flex h-12 w-10 items-center justify-center disabled:opacity-30"><PlusIcon size={16} /></button>
                </span>
              </li>
            ))}
          </ul>
          {coupons.node}
          {coupons.discount > 0 && <p className="mt-2 flex justify-between text-[14px]"><span>{t("쿠폰 할인")}</span><span className="font-bold">−{won(coupons.discount)}</span></p>}
          <div className="mt-3 flex items-end justify-between border-t border-line pt-3">
            <span className="font-semibold">{t("합계")}</span>
            <span className="text-right"><span className="block text-[20px] font-extrabold">{won(Math.max(0, total - coupons.discount))}</span><span className="block text-[13px] text-muted">{t("부가세 포함, 배송비는 판매자 안내를 따라요")}</span></span>
          </div>
          <div className="mt-4"><PrimaryButton onClick={order} disabled={checkout.busy}>{checkout.busy ? t("결제를 준비하는 중…") : t("주문하기")}</PrimaryButton></div>
          {msg && <p role="status" className="mt-2 text-center font-semibold">{msg}</p>}
        </>
      )}
      {checkout.error && <p role="alert" className="mt-2 text-center font-semibold">{checkout.error}</p>}
    </section>
  );
}

function ProductCard({ p, inCart, onAdd, coupon }: { p: Product; inCart: number; onAdd: () => void; coupon?: boolean }) {
  return (
    <article id={`product-${p.id}`} className="card flex scroll-mt-24 flex-col px-1.5 pb-3 pt-1.5">
      <Link href={`/shop/${p.id}`} aria-label={t("{title} 자세히 보기", { title: p.title })} className="block h-[118px] overflow-hidden rounded-[15px]"><Cover src={p.imageUrl} alt={p.title} category={p.category === "TRADITIONAL_LIQUOR" ? "FERMENTATION" : "COOKING"} food={false} /></Link>
      <h2 className="mt-[11px] line-clamp-2 px-1.5 text-[15px] font-semibold leading-[21px] tracking-[-0.4px]"><Link href={`/shop/${p.id}`} className="hover:underline">{p.title}</Link></h2>
      <p className="px-1.5 text-[13px] leading-[19px] text-muted">{p.seller.displayName}</p>
      <Stars value={p.rating} count={p.reviewCount} className="px-1.5" />
      {coupon && <Link href={`/shop/${p.id}#coupons`} className="inline-flex min-h-7 items-center px-1.5 text-[13px] font-semibold text-[#80590a]">{t("쿠폰 받기, 광고")}</Link>}
      <div className="mt-auto flex items-center justify-between gap-2 pl-1.5 pr-0.5 pt-1.5">
        <p className="text-[16px] font-semibold">{won(p.priceKrw)}</p>
        <button type="button" onClick={onAdd} disabled={p.stock <= 0 || (p.stock > 0 && inCart >= p.stock)}
          aria-label={p.stock <= 0 ? t("품절") : inCart ? t("담기 ({n}개 담음)", { n: inCart }) : t("담기")}
          className="sd-press-icon flex h-11 min-w-11 shrink-0 items-center justify-center gap-1 rounded-[14px] bg-sage px-2.5 text-[14px] font-semibold text-on-sage disabled:bg-stone disabled:text-muted">
          {p.stock <= 0 ? t("품절") : <><PlusIcon size={18} />{inCart > 0 && <span className="tabular-nums">{inCart}</span>}</>}
        </button>
      </div>
    </article>
  );
}

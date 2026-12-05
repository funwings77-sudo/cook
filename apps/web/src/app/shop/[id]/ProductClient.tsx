"use client";

import Link from "next/link";
import { useState } from "react";
import type { Product } from "@sotdam/shared";
import { won } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/hooks";
import { allergenLabel } from "@/lib/labels";
import { readCart, writeCart } from "@/lib/storage";
import { Cover } from "@/components/Cover";
import { SplitView } from "@/components/SplitView";
import { PrimaryButton, Screen, SectionTitle, SecondaryButton, Tag } from "@/components/ui";
import { EmptyState, ErrorState, Skeleton } from "@/components/states";
import { ArrowLeft } from "@/components/Icons";
import { useToast } from "@/components/v3ui";
import { CouponChips, Stars } from "@/components/v4ui";
import { ReviewForm, ReviewItem } from "@/components/ReviewForm";

export function ProductClient({ id }: { id: number }) {
  const { user, ready } = useAuth();
  // 상품 1건 API가 없어서 마켓 목록에서 찾는다.
  const q = useAsync(() => api.commerce.products(), [user?.id], ready && Number.isFinite(id));
  const p = q.data?.find((x) => x.id === id);
  const hidden = p?.adultOnly && !user?.adultVerified;
  return (
    <Screen>
      <Link href="/shop" className="inline-flex min-h-12 items-center gap-2 font-bold"><ArrowLeft size={20} /> 마켓</Link>
      {!ready || q.loading ? <Skeleton className="mt-4 h-96" />
        : q.error ? <div className="mt-4"><ErrorState error={q.error} onRetry={q.reload} /></div>
        : !p ? <div className="mt-4"><EmptyState emoji="🧺" title="상품을 찾을 수 없어요" body="판매가 끝났거나 아직 심사 중인 상품일 수 있어요." /></div>
        : hidden ? <div className="mt-4"><EmptyState emoji="🔞" title="성인 확인이 필요한 상품이에요" body="전통주는 성인 확인을 한 사람에게만 보여요." action={<Link href={user ? "/me#adult" : "/login?next=/shop"} className="inline-flex min-h-12 items-center rounded-[28px] bg-inverse px-6 font-bold text-inverse-fg">{user ? "성인 확인하기" : "로그인하기"}</Link>} /></div>
        : <ProductBody p={p} />}
    </Screen>
  );
}

function ProductBody({ p }: { p: Product }) {
  const toast = useToast();
  return (
    <div className="mt-2">
      <SplitView paneLabel="담기" pane={<BuyPane p={p} onAdded={() => toast.show(`장바구니에 담았어요 · ${p.title}`)} />}>
        <div className="aspect-[4/3] overflow-hidden rounded-[22px]"><Cover src={p.imageUrl} alt={p.title} category={p.category === "TRADITIONAL_LIQUOR" ? "FERMENTATION" : "COOKING"} iconSize={64} /></div>
        <h1 className="mt-4 font-serif text-[28px] font-bold leading-tight">{p.title}</h1>
        <p className="mt-1 flex flex-wrap items-center gap-2 text-[15px] text-muted">{p.seller.displayName}{p.seller.verified ? " ✓" : ""} <Stars value={p.rating} count={p.reviewCount} /></p>
        {p.tools && p.tools.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{p.tools.map((t) => <Tag key={t}>{t}</Tag>)}</div>}
        <div id="coupons" className="scroll-mt-24"><CouponChips productId={p.id} className="mt-5" /></div>
        {!!(p.ingredientsText || p.allergens?.length || p.nutrition || p.netGrams) && (
          <>
            <SectionTitle>상품 정보</SectionTitle>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-[22px] border border-line p-5 text-[15px]">
              {!!p.netGrams && <><dt className="text-muted">내용량</dt><dd>{p.netGrams}g{p.unitPricePer100gKrw ? ` · 100g당 ${won(p.unitPricePer100gKrw)}` : ""}</dd></>}
              {p.ingredientsText && <><dt className="text-muted">원재료</dt><dd>{p.ingredientsText}</dd></>}
              {p.allergens && p.allergens.length > 0 && <><dt className="text-muted">알레르기</dt><dd>{p.allergens.map((a) => allergenLabel[a]).join(", ")}</dd></>}
              {p.nutrition && <><dt className="text-muted">영양({p.nutrition.per})</dt><dd>{p.nutrition.kcal}kcal · 탄수 {p.nutrition.carbs}g · 단백질 {p.nutrition.protein}g · 지방 {p.nutrition.fat}g · 나트륨 {p.nutrition.sodiumMg}mg</dd></>}
            </dl>
            <p className="mt-2 text-[13px] text-muted">판매자가 적은 정보예요.</p>
          </>
        )}
        <Reviews product={p} />
      </SplitView>
      {toast.node}
    </div>
  );
}

function BuyPane({ p, onAdded }: { p: Product; onAdded: () => void }) {
  const [qty, setQty] = useState(1);
  function add() {
    const cur = readCart();
    const found = cur.find((l) => l.productId === p.id);
    const max = p.stock || 99;
    writeCart(found ? cur.map((l) => (l.productId === p.id ? { ...l, qty: Math.min(max, l.qty + qty) } : l))
      : [...cur, { productId: p.id, qty: Math.min(max, qty), title: p.title, priceKrw: p.priceKrw, imageUrl: p.imageUrl, stock: p.stock }]);
    onAdded();
  }
  return (
    <section className="rounded-[22px] border border-line p-5">
      <p className="text-[24px] font-extrabold">{won(p.priceKrw)}</p>
      <p className="text-[13px] text-muted">부가세 포함 · 배송비는 판매자 안내를 따라요</p>
      <div className="mt-4 flex items-center justify-between">
        <span className="font-semibold">수량</span>
        <span className="flex items-center rounded-[20px] bg-stone">
          <button type="button" aria-label="하나 빼기" disabled={qty <= 1} onClick={() => setQty((n) => n - 1)} className="h-12 w-12 text-xl disabled:opacity-30">−</button>
          <span className="w-8 text-center font-bold" aria-live="polite">{qty}</span>
          <button type="button" aria-label="하나 더" disabled={!!p.stock && qty >= p.stock} onClick={() => setQty((n) => n + 1)} className="h-12 w-12 text-xl disabled:opacity-30">+</button>
        </span>
      </div>
      <div className="mt-4 space-y-2">
        <PrimaryButton onClick={add} disabled={p.stock <= 0}>{p.stock <= 0 ? "품절" : "장바구니에 담기"}</PrimaryButton>
        <SecondaryButton href="/shop" className="w-full">장바구니 보기 · 주문하기</SecondaryButton>
      </div>
      <p className="mt-3 text-[13px] text-muted">받은 쿠폰은 장바구니에서 주문할 때 골라 쓸 수 있어요.</p>
    </section>
  );
}

function Reviews({ product }: { product: Product }) {
  const { user } = useAuth();
  const [page, setPage] = useState(0);
  const [tick, setTick] = useState(0);
  const q = useAsync(() => api.products.reviews(product.id, page), [product.id, page, tick]);
  const [writing, setWriting] = useState(false);
  return (
    <section aria-labelledby="reviews-title">
      <SectionTitle action={user && !writing ? <SecondaryButton onClick={() => setWriting(true)}>리뷰 쓰기</SecondaryButton> : undefined}>
        <span id="reviews-title">리뷰{q.data ? ` ${q.data.total}` : ""}</span>
      </SectionTitle>
      {writing && (
        <div className="mb-4 rounded-[22px] border border-line p-5">
          <p className="mb-2 text-[14px] text-muted">이 상품을 산 사람만 쓸 수 있어요(1명당 1개).</p>
          <ReviewForm onSubmit={async (b) => { const r = await api.products.review(product.id, b); setTick((t) => t + 1); return r; }} />
        </div>
      )}
      {q.loading ? <Skeleton className="h-32" />
        : q.error ? <ErrorState compact error={q.error} onRetry={() => setTick((t) => t + 1)} />
        : !q.data?.items.length ? <EmptyState emoji="📝" title="아직 리뷰가 없어요" body="산 뒤에 첫 리뷰를 남겨 주세요." />
        : (
          <>
            <ul className="divide-y divide-line">{q.data.items.map((r) => <ReviewItem key={r.id} r={r} />)}</ul>
            {q.data.total > (page + 1) * q.data.size && (
              <SecondaryButton onClick={() => setPage((n) => n + 1)} className="mt-2 w-full">다음 리뷰 보기</SecondaryButton>
            )}
            {page > 0 && <button type="button" onClick={() => setPage(0)} className="mt-2 min-h-12 text-[14px] font-semibold text-muted underline">처음으로</button>}
          </>
        )}
    </section>
  );
}

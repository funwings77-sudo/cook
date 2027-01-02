"use client";

import Link from "next/link";
import { useState } from "react";
import type { MyCoupon } from "@sotdam/shared";
import { won, t } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/hooks";
import { dateText } from "@/lib/format";
import { Note, Screen } from "@/components/ui";
import { EmptyState, ErrorState, LoginPrompt, Skeleton } from "@/components/states";
import { PageHead } from "@/components/v3ui";
import { AdLabel, StatusPill } from "@/components/v4ui";
import { Cover } from "@/components/Cover";

function couponState(c: MyCoupon): { label: string; usable: boolean } {
  if (c.usedAt) return { label: t("{date} 사용함", { date: dateText(c.usedAt) }), usable: false };
  if (new Date(c.expiresAt).getTime() < Date.now()) return { label: t("기간 지남"), usable: false };
  return { label: t("{date}까지", { date: dateText(c.expiresAt) }), usable: true };
}

export function CouponsClient() {
  const { user, ready } = useAuth();
  const [status, setStatus] = useState<"USABLE" | "ALL">("USABLE");
  const q = useAsync(() => api.promotions.myCoupons(status), [status, user?.id], ready && !!user);
  return (
    <Screen>
      <PageHead title={t("내 쿠폰")} back="/me" soft={t("주문할 때 쓰는")} strong={t("할인 쿠폰")} sub={t("레시피·상품 화면에서 받은 할인 쿠폰이에요. 장바구니에서 주문할 때 골라 써요.")} />
      <div className="segment mt-5">
        <button type="button" aria-pressed={status === "USABLE"} onClick={() => setStatus("USABLE")}>{t("쓸 수 있는 쿠폰")}</button>
        <button type="button" aria-pressed={status === "ALL"} onClick={() => setStatus("ALL")}>{t("모두")}</button>
      </div>
      <div className="mt-5">
        {!ready ? <Skeleton className="h-40" />
          : !user ? <LoginPrompt what={t("받은 쿠폰을 볼 수 있어요")} next="/me/coupons" />
          : q.loading ? <div className="space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-20" />)}</div>
          : q.error ? <ErrorState error={q.error} onRetry={q.reload} />
          : !q.data?.length ? <EmptyState emoji="🎟️" title={status === "USABLE" ? t("쓸 수 있는 쿠폰이 없어요") : t("받은 쿠폰이 없어요")} body={t("레시피 재료나 마켓 상품 화면에서 쿠폰을 받을 수 있어요.")} action={<Link href="/shop" className="inline-flex min-h-12 items-center rounded-[15px] bg-sage px-6 font-bold text-on-sage">{t("마켓 보기")}</Link>} />
          : (
            <ul className="divide-y divide-line card">
              {q.data.map((c) => {
                const st = couponState(c);
                return (
                  <li key={c.id} className={`flex items-center gap-3 p-4 ${st.usable ? "" : "opacity-60"}`}>
                    <span className="h-14 w-14 shrink-0 overflow-hidden rounded-[12px]"><Cover src={c.promotion.product.imageUrl} alt="" iconSize={20} /></span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-1.5"><span className="text-[16px] font-bold">{c.promotion.title}</span><AdLabel /></span>
                      <span className="block text-[13px] text-muted">{c.promotion.brand.displayName}, {c.promotion.product.title}{c.promotion.minQty > 1 ? `, ${t("{n}개 이상", { n: c.promotion.minQty })}` : ""}</span>
                      <span className="mt-1 block"><StatusPill tone={st.usable ? "ok" : "plain"}>{st.label}</StatusPill>{c.orderNo && <span className="ml-2 text-[13px] text-muted">{t("주문 {no}", { no: c.orderNo })}</span>}</span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block text-[17px] font-extrabold">−{won(c.promotion.discountKrw)}</span>
                      {st.usable && <Link href={`/shop/${c.promotion.product.id}`} className="inline-flex min-h-12 items-center text-[14px] font-semibold underline">{t("상품 보기")}</Link>}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
      </div>
      <Note icon="ticket">{t("쿠폰은 쿠폰을 낸 판매자가 할인 금액을 부담해요. 최종 결제 금액은 결제 페이지에서 확인해요.")}</Note>
    </Screen>
  );
}

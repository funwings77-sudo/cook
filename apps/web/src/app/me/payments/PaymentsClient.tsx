"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { PaymentIntent } from "@sotdam/shared";
import { won, t, tk } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/hooks";
import { checkoutPath, kindLabel, statusLabel } from "@/lib/checkout";
import { dateText, dateTimeText } from "@/lib/format";
import { Screen } from "@/components/ui";
import { EmptyState, ErrorState, LoginPrompt, Skeleton } from "@/components/states";
import { PageHead } from "@/components/v3ui";

type Tab = "payments" | "orders" | "bookings";
const tabs: { key: Tab; label: string }[] = [{ key: "payments", label: tk("결제") }, { key: "orders", label: tk("주문") }, { key: "bookings", label: tk("예약") }];

export function PaymentsClient() {
  const { user, ready } = useAuth();
  const [tab, setTab] = useState<Tab>("payments");
  const [picked, setPicked] = useState(false);
  // 세 목록을 한 번에 불러 탭에 개수를 보이고, 주소에 탭이 없으면 내용이 있는 첫 탭을 연다(구독 결제가 없으면 주문·예약이 비어 보이던 문제)
  const payQ = useAsync(() => api.payments.mine(), [user?.id], !!user);
  const orderQ = useAsync(() => api.commerce.myOrders(), [user?.id], !!user);
  const bookQ = useAsync(() => api.commerce.myBookings(), [user?.id], !!user);
  const counts: Record<Tab, number | undefined> = { payments: payQ.data?.length, orders: orderQ.data?.length, bookings: bookQ.data?.length };
  useEffect(() => {
    const h = window.location.hash.slice(1);
    if (h === "payments" || h === "orders" || h === "bookings") { setTab(h); setPicked(true); }
  }, []);
  useEffect(() => {
    const settled = (q: { data?: unknown; error: unknown }) => q.data !== undefined || !!q.error;
    if (picked || !settled(payQ) || !settled(orderQ) || !settled(bookQ)) return;
    const first = tabs.find((tb) => (counts[tb.key] ?? 0) > 0);
    if (first) setTab(first.key);
    setPicked(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picked, payQ.data, orderQ.data, bookQ.data, payQ.error, orderQ.error, bookQ.error]);

  return (
    <Screen className="max-w-2xl">
      <PageHead title={t("결제 내역")} back="/me" soft={t("결제·주문·예약을")} strong={t("한곳에서 봐요")} />
      {!ready ? <Skeleton className="mt-6 h-64" /> : !user ? <div className="mt-6"><LoginPrompt what={t("결제·주문·예약 내역을 볼 수 있어요")} next="/me/payments" /></div> : (
        <>
          <div role="tablist" aria-label={t("내역 종류")} className="mt-5 inline-flex rounded-[18px] glass p-1">
            {tabs.map((tb) => (
              <button key={tb.key} type="button" role="tab" aria-selected={tab === tb.key}
                onClick={() => { setTab(tb.key); setPicked(true); history.replaceState(null, "", `#${tb.key}`); }}
                className={`min-h-12 rounded-[24px] px-5 font-bold ${tab === tb.key ? "bg-sage text-on-sage" : ""}`}>{t(tb.label)}{counts[tb.key] ? <span className="ml-1 tabular-nums opacity-80">{counts[tb.key]}</span> : null}</button>
            ))}
          </div>
          <div className="mt-6 anim-fade" key={tab}>
            {tab === "payments" ? <Payments q={payQ} /> : tab === "orders" ? <Orders q={orderQ} /> : <Bookings q={bookQ} />}
          </div>
        </>
      )}
    </Screen>
  );
}

function Row({ title, sub, amount, status, href }: { title: string; sub: string; amount: number; status: string; href?: string }) {
  const body = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-bold">{title}</span>
        <span className="block text-[13px] text-muted">{sub}</span>
      </span>
      <span className="text-right">
        <span className="block font-extrabold">{won(amount)}</span>
        <span className="block text-[13px] text-muted">{status}</span>
      </span>
    </>
  );
  return <li>{href ? <Link href={href} className="flex min-h-16 items-center gap-3 px-4 py-3">{body}</Link> : <div className="flex min-h-16 items-center gap-3 px-4 py-3">{body}</div>}</li>;
}

function List({ children }: { children: React.ReactNode }) {
  return <ul className="divide-y divide-line rounded-[18px] glass">{children}</ul>;
}

type Q<T> = ReturnType<typeof useAsync<T>>;

function Payments({ q }: { q: Q<PaymentIntent[]> }) {
  if (q.loading) return <Skeleton className="h-48" />;
  if (q.error) return <ErrorState error={q.error} onRetry={q.reload} />;
  const list = (q.data ?? []).slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (!list.length) return <EmptyState emoji="🧾" title={t("아직 결제한 것이 없어요")} />;
  const open = (p: PaymentIntent) => (p.status === "READY" && new Date(p.expiresAt).getTime() > Date.now() ? checkoutPath(p) : undefined);
  return (
    <>
      <List>
        {list.map((p) => (
          <Row key={p.orderNo} title={p.orderName} sub={`${kindLabel[p.kind]} · ${dateTimeText(p.createdAt)}`} amount={p.amountKrw}
            status={p.status === "READY" && open(p) ? t("결제 이어 하기") : statusLabel[p.status]} href={open(p)} />
        ))}
      </List>
      <p className="mt-3 text-[13px] text-muted">{t("금액은 부가세 포함이에요. 취소·환불은 고객센터로 알려 주세요.")}</p>
    </>
  );
}

function Orders({ q }: { q: Q<Awaited<ReturnType<typeof api.commerce.myOrders>>> }) {
  if (q.loading) return <Skeleton className="h-48" />;
  if (q.error) return <ErrorState error={q.error} onRetry={q.reload} />;
  if (!q.data?.length) return <EmptyState emoji="📦" title={t("아직 주문한 상품이 없어요")} action={<Link href="/shop" className="inline-flex min-h-12 items-center rounded-[18px] bg-sage px-6 font-bold text-on-sage">{t("장보러 가기")}</Link>} />;
  return (
    <List>
      {q.data.map((o) => <Row key={o.id} title={o.items} sub={`${o.seller} · ${dateText(o.createdAt)}`} amount={o.amountKrw} status={o.status === "PAID" ? t("결제 완료") : t("취소됨")} />)}
    </List>
  );
}

function Bookings({ q }: { q: Q<Awaited<ReturnType<typeof api.commerce.myBookings>>> }) {
  if (q.loading) return <Skeleton className="h-48" />;
  if (q.error) return <ErrorState error={q.error} onRetry={q.reload} />;
  if (!q.data?.length) return <EmptyState emoji="🗓️" title={t("아직 예약한 체험이 없어요")} action={<Link href="/experiences" className="inline-flex min-h-12 items-center rounded-[18px] bg-sage px-6 font-bold text-on-sage">{t("체험 보러 가기")}</Link>} />;
  return (
    <List>
      {q.data.map((b) => <Row key={b.id} title={b.experience} sub={`${dateTimeText(b.startsAt)} · ${t("{n}명", { n: b.people })}`} amount={b.amountKrw} status={b.status === "CONFIRMED" ? t("예약 확정") : t("취소됨")} href={`/experiences/${b.experienceId}`} />)}
    </List>
  );
}

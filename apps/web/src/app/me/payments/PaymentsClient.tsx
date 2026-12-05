"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { PaymentIntent } from "@sotdam/shared";
import { won } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/hooks";
import { checkoutPath, kindLabel, statusLabel } from "@/lib/checkout";
import { dateText, dateTimeText } from "@/lib/format";
import { Screen } from "@/components/ui";
import { EmptyState, ErrorState, LoginPrompt, Skeleton } from "@/components/states";
import { ArrowLeft } from "@/components/Icons";

type Tab = "payments" | "orders" | "bookings";
const tabs: { key: Tab; label: string }[] = [{ key: "payments", label: "결제" }, { key: "orders", label: "주문" }, { key: "bookings", label: "예약" }];

export function PaymentsClient() {
  const { user, ready } = useAuth();
  const [tab, setTab] = useState<Tab>("payments");
  useEffect(() => {
    const h = window.location.hash.slice(1);
    if (h === "orders" || h === "bookings") setTab(h);
  }, []);

  return (
    <Screen className="max-w-2xl">
      <Link href="/me" className="inline-flex min-h-12 items-center gap-2 font-bold"><ArrowLeft size={20} /> 나</Link>
      <h1 className="mt-2 font-serif text-[26px] font-bold">내 결제 내역</h1>
      {!ready ? <Skeleton className="mt-6 h-64" /> : !user ? <div className="mt-6"><LoginPrompt what="결제·주문·예약 내역을 볼 수 있어요" next="/me/payments" /></div> : (
        <>
          <div role="tablist" aria-label="내역 종류" className="mt-5 inline-flex rounded-[28px] border border-line p-1">
            {tabs.map((t) => (
              <button key={t.key} type="button" role="tab" aria-selected={tab === t.key}
                onClick={() => { setTab(t.key); history.replaceState(null, "", `#${t.key}`); }}
                className={`min-h-12 rounded-[24px] px-5 font-bold ${tab === t.key ? "bg-inverse text-inverse-fg" : ""}`}>{t.label}</button>
            ))}
          </div>
          <div className="mt-6 anim-fade" key={tab}>
            {tab === "payments" ? <Payments /> : tab === "orders" ? <Orders /> : <Bookings />}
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
  return <ul className="divide-y divide-line rounded-[22px] border border-line">{children}</ul>;
}

function Payments() {
  const q = useAsync(() => api.payments.mine(), []);
  if (q.loading) return <Skeleton className="h-48" />;
  if (q.error) return <ErrorState error={q.error} onRetry={q.reload} />;
  const list = (q.data ?? []).slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (!list.length) return <EmptyState emoji="🧾" title="아직 결제한 것이 없어요" />;
  const open = (p: PaymentIntent) => (p.status === "READY" && new Date(p.expiresAt).getTime() > Date.now() ? checkoutPath(p) : undefined);
  return (
    <>
      <List>
        {list.map((p) => (
          <Row key={p.orderNo} title={p.orderName} sub={`${kindLabel[p.kind]} · ${dateTimeText(p.createdAt)}`} amount={p.amountKrw}
            status={p.status === "READY" && open(p) ? "결제 이어 하기" : statusLabel[p.status]} href={open(p)} />
        ))}
      </List>
      <p className="mt-3 text-[13px] text-muted">금액은 부가세 포함이에요. 취소·환불은 고객센터로 알려 주세요.</p>
    </>
  );
}

function Orders() {
  const q = useAsync(() => api.commerce.myOrders(), []);
  if (q.loading) return <Skeleton className="h-48" />;
  if (q.error) return <ErrorState error={q.error} onRetry={q.reload} />;
  if (!q.data?.length) return <EmptyState emoji="📦" title="아직 주문한 상품이 없어요" action={<Link href="/shop" className="inline-flex min-h-12 items-center rounded-[28px] bg-inverse px-6 font-bold text-inverse-fg">장보러 가기</Link>} />;
  return (
    <List>
      {q.data.map((o) => <Row key={o.id} title={o.items} sub={`${o.seller} · ${dateText(o.createdAt)}`} amount={o.amountKrw} status={o.status === "PAID" ? "결제 완료" : "취소됨"} />)}
    </List>
  );
}

function Bookings() {
  const q = useAsync(() => api.commerce.myBookings(), []);
  if (q.loading) return <Skeleton className="h-48" />;
  if (q.error) return <ErrorState error={q.error} onRetry={q.reload} />;
  if (!q.data?.length) return <EmptyState emoji="🗓️" title="아직 예약한 체험이 없어요" action={<Link href="/experiences" className="inline-flex min-h-12 items-center rounded-[28px] bg-inverse px-6 font-bold text-inverse-fg">체험 보러 가기</Link>} />;
  return (
    <List>
      {q.data.map((b) => <Row key={b.id} title={b.experience} sub={`${dateTimeText(b.startsAt)} · ${b.people}명`} amount={b.amountKrw} status={b.status === "CONFIRMED" ? "예약 확정" : "취소됨"} href={`/experiences/${b.experienceId}`} />)}
    </List>
  );
}

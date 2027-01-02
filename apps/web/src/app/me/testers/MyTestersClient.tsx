"use client";

import Link from "next/link";
import { useState } from "react";
import type { TesterApplication } from "@sotdam/shared";
import { t } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/hooks";
import { dateText } from "@/lib/format";
import { testerAppStatusLabel } from "@/lib/labels";
import { Cover } from "@/components/Cover";
import { Checklist, type CheckState } from "@/components/Checklist";
import { Field, PrimaryButton, Screen, inputCls } from "@/components/ui";
import { EmptyState, ErrorState, LoginPrompt, Skeleton } from "@/components/states";
import { ActionError, Details, PageHead, useAction } from "@/components/v3ui";
import { StatusPill } from "@/components/v4ui";
import { ReviewForm } from "@/components/ReviewForm";
import { Glyph } from "@/components/Icons";

export function MyTestersClient() {
  const { user, ready } = useAuth();
  const q = useAsync(() => api.testers.mine(), [user?.id], ready && !!user);
  return (
    <Screen>
      <PageHead title={t("내 체험단")} back="/me" soft={t("지원한 체험단이")} strong={t("어디까지 왔나요")} sub={t("지원한 체험단의 진행 상황이에요.")} />
      <div className="mt-5">
        {!ready ? <Skeleton className="h-40" />
          : !user ? <LoginPrompt what={t("지원한 체험단을 볼 수 있어요")} next="/me/testers" />
          : q.loading ? <div className="space-y-3">{[0, 1].map((i) => <Skeleton key={i} className="h-40" />)}</div>
          : q.error ? <ErrorState error={q.error} onRetry={q.reload} />
          : !q.data?.length ? <EmptyState emoji="🧪" title={t("지원한 체험단이 없어요")} body={t("마음에 드는 상품이 있으면 지원해 봐요.")} action={<Link href="/testers" className="inline-flex min-h-12 items-center rounded-[15px] bg-sage px-6 text-[15px] font-semibold text-on-sage">{t("체험단 보러 가기")}</Link>} />
          : <ul className="space-y-4">{q.data.map((a) => <li key={a.id}><AppCard a={a} onChanged={q.reload} /></li>)}</ul>}
      </div>
    </Screen>
  );
}

function AppCard({ a: initial, onChanged }: { a: TesterApplication; onChanged: () => void }) {
  const [a, setA] = useState(initial);
  const c = a.campaign;
  const selected = a.status === "SELECTED" || a.status === "REVIEWED";
  const steps: { key: string; label: string; sub?: string; state: CheckState }[] = [
    { key: "apply", label: t("지원"), sub: dateText(a.createdAt), state: "done" },
    { key: "pick", label: a.status === "NOT_SELECTED" ? t("이번엔 선정되지 않았어요") : t("선정"), sub: a.status === "APPLIED" ? t("결과를 기다리고 있어요") : undefined, state: a.status === "APPLIED" ? "current" : "done" },
    ...(a.status === "NOT_SELECTED" ? [] : [
      { key: "ship", label: t("배송지 적기"), sub: a.shipping ? t("적었어요") : undefined, state: (!selected ? "todo" : a.shipping ? "done" : "current") as CheckState },
      { key: "review", label: t("리뷰 남기기"), sub: t("{date}까지", { date: dateText(c.reviewBy) }), state: (a.status === "REVIEWED" ? "done" : selected && a.shipping ? "current" : "todo") as CheckState },
    ]),
  ];
  return (
    <section className="card p-[18px]">
      <div className="flex items-start gap-3">
        <span className="h-16 w-16 shrink-0 overflow-hidden rounded-[14px]"><Cover src={c.product.imageUrl} alt="" iconSize={22} /></span>
        <div className="min-w-0 flex-1">
          <Link href={`/testers/${c.id}`} className="text-[18px] font-bold leading-snug hover:underline">{c.title}</Link>
          <p className="text-[13px] text-muted">{c.brand.displayName}, {c.product.title}</p>
          <p className="mt-1"><StatusPill tone={selected ? "ok" : "plain"}>{testerAppStatusLabel[a.status]}</StatusPill></p>
        </div>
      </div>
      <Checklist className="mt-4" items={steps} />
      {a.status === "SELECTED" && !a.shipping && <ShippingForm appId={a.id} onSaved={(x) => { setA(x); onChanged(); }} />}
      {a.status === "SELECTED" && a.shipping && (
        <>
          <Details summary={t("배송지 보기·고치기")} className="mt-2">
            <p>{a.shipping.name}, {a.shipping.phone}</p><p>{a.shipping.address}</p>
            <ShippingForm appId={a.id} initial={a.shipping} onSaved={(x) => { setA(x); onChanged(); }} bare />
          </Details>
          <div className="mt-4 card p-4">
            <p className="mb-2 font-bold">{t("리뷰 남기기")}</p>
            <ReviewForm tester withPhoto onSubmit={async (b) => { const r = await api.testers.review(a.id, b); setA({ ...a, status: "REVIEWED" }); return r; }} />
          </div>
        </>
      )}
    </section>
  );
}

function ShippingForm({ appId, initial, onSaved, bare }: { appId: number; initial?: TesterApplication["shipping"]; onSaved: (a: TesterApplication) => void; bare?: boolean }) {
  const [name, setName] = useState(initial?.name ?? "");
  const [phone, setPhone] = useState(initial?.phone ?? "");
  const [address, setAddress] = useState(initial?.address ?? "");
  const act = useAction();
  const ok = name.trim() && /^[0-9-+ ]{8,}$/.test(phone.trim()) && address.trim().length >= 5;
  async function save(e: React.FormEvent) {
    e.preventDefault();
    const r = await act.run(() => api.testers.shipping(appId, { name: name.trim(), phone: phone.trim(), address: address.trim() }));
    if (r) onSaved(r);
  }
  return (
    <form onSubmit={save} className={`mt-3 space-y-3 ${bare ? "" : "card p-4"}`}>
      {!bare && <p className="font-bold">{t("배송지 적기")}</p>}
      <p className="rounded-[14px] bg-stone px-4 py-3 text-[14px] font-semibold"><Glyph e="🔒" size={17} className="mr-1.5" />{t("브랜드만 보고 캠페인 종료 30일 뒤 지워져요.")}</p>
      <Field label={t("받는 사람")}><input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" className={inputCls} /></Field>
      <Field label={t("전화번호")}><input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" autoComplete="tel" placeholder="010-0000-0000" className={inputCls} /></Field>
      <Field label={t("주소")}><input value={address} onChange={(e) => setAddress(e.target.value)} autoComplete="street-address" className={inputCls} /></Field>
      <PrimaryButton type="submit" disabled={!ok || act.busy} accent={false}>{act.busy ? t("저장하는 중…") : t("배송지 저장")}</PrimaryButton>
      <ActionError error={act.error} />
    </form>
  );
}

"use client";

import Link from "next/link";
import { useState } from "react";
import { regionLabel, t, won } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { errorKind } from "@/lib/errors";
import { useCheckout } from "@/lib/checkout";
import { useAsync } from "@/lib/hooks";
import { dateTimeText, minutesText } from "@/lib/format";
import { Cover } from "@/components/Cover";
import { PrimaryButton, Screen } from "@/components/ui";
import { EmptyState, ErrorState, Skeleton } from "@/components/states";
import { Ic, MinusIcon, PlusIcon } from "@/components/Icons";
import { TopBar } from "@/components/TopBar";

export function ExperienceDetail({ id }: { id: number }) {
  const { user, ready } = useAuth();
  const checkout = useCheckout();
  const q = useAsync(() => api.experiences.get(id), [id, user?.id], ready && Number.isFinite(id));
  const [slotId, setSlot] = useState<number | null>(null);
  const [people, setPeople] = useState(1);
  const [msg, setMsg] = useState<string | null>(null);

  const e = q.data;
  const slot = e?.slots.find((s) => s.id === slotId);

  const busy = checkout.busy;
  async function book() {
    if (!e || !slotId) return;
    setMsg(null);
    // 좌석·성인 여부는 서버가 checkout에서 먼저 검사한다.
    await checkout.start({ kind: "BOOKING", experienceId: e.id, slotId, people }, {
      loggedIn: !!user,
      onDone: (intent) => { setMsg(t("예약했어요! 결제 금액은 {amount}이에요.", { amount: won(intent.amountKrw) })); q.reload(); },
    });
  }

  return (
    <Screen className="max-w-2xl">
      <TopBar title={t("체험")} backHref="/experiences" />
      {q.loading || !ready ? <Skeleton className="mt-4 h-80" /> :
        q.error ? (errorKind(q.error) === "adult"
          ? <div className="mt-4"><EmptyState emoji="🔞" title={t("성인 확인이 필요한 체험이에요")} action={<Link href="/me#adult" className="inline-flex min-h-12 items-center rounded-[15px] bg-sage px-6 text-[15px] font-semibold text-on-sage">{t("성인 확인하기")}</Link>} /></div>
          : <div className="mt-4"><ErrorState error={q.error} onRetry={q.reload} /></div>) :
        e && (!e.adultOnly || user?.adultVerified) ? (
          <article className="mt-2">
            <div className="aspect-[16/9] overflow-hidden rounded-[20px]"><Cover src={e.coverUrl} alt={e.title} /></div>
            <h1 className="mt-4 text-[25px] font-semibold leading-[35px] tracking-[-0.9px]">{e.title}</h1>
            <p className="text-[15px] text-muted">{regionLabel(e.region)}, {minutesText(e.minutes)}, {e.host.displayName}</p>
            <p className="mt-3 text-[16px]">{e.summary}</p>
            {e.adultOnly && <p className="mt-3 flex items-center gap-2 rounded-[14px] bg-sd-brand-weak text-[#80590a] px-4 py-3 text-[15px] font-semibold"><Ic name="glass" size={18} exact />{t("술을 마시는 체험이에요. 운전하지 않아요.")}</p>}

            <h2 className="mt-8 text-[19px] font-semibold leading-[27px] tracking-[-0.6px]">{t("날짜 고르기")}</h2>
            {!e.slots.length ? <p className="mt-2 text-muted">{t("지금은 예약할 수 있는 날이 없어요.")}</p> : (
              <div className="mt-3 grid grid-cols-2 gap-2">
                {e.slots.map((s) => (
                  <button key={s.id} type="button" disabled={s.remaining <= 0} onClick={() => { setSlot(s.id); setPeople((p) => Math.min(p, s.remaining)); }} aria-pressed={slotId === s.id}
                    className={`min-h-16 rounded-[17px] px-4 text-left disabled:opacity-40 ${slotId === s.id ? "bg-sage text-on-sage" : "border border-line"}`}>
                    <span className="block font-bold">{dateTimeText(s.startsAt)}</span>
                    <span className="block text-[13px] opacity-75">{s.remaining > 0 ? t("{n}자리 남았어요", { n: s.remaining }) : t("마감")}</span>
                  </button>
                ))}
              </div>
            )}

            {slot && (
              <div className="mt-6 flex items-center justify-between card p-4">
                <span className="font-bold">{t("사람 수")}</span>
                <div className="flex items-center gap-2">
                  <button type="button" aria-label={t("한 명 줄이기")} disabled={people <= 1} onClick={() => setPeople((p) => p - 1)} className="flex h-12 w-12 items-center justify-center rounded-[15px] border border-line bg-white disabled:opacity-40"><MinusIcon /></button>
                  <span className="w-8 text-center text-lg font-extrabold" aria-live="polite">{people}</span>
                  <button type="button" aria-label={t("한 명 늘리기")} disabled={people >= slot.remaining} onClick={() => setPeople((p) => p + 1)} className="flex h-12 w-12 items-center justify-center rounded-[15px] border border-line bg-white disabled:opacity-40"><PlusIcon /></button>
                </div>
              </div>
            )}
            <div className="mt-6">
              <PrimaryButton onClick={book} disabled={!slot || busy}>{busy ? t("결제를 준비하는 중…") : slot ? t("{amount} 예약하기", { amount: won(e.priceKrw * people) }) : t("날짜를 먼저 골라요")}</PrimaryButton>
            </div>
            {(msg || checkout.error) && <p role="status" className="mt-3 text-center font-semibold">{msg ?? checkout.error}</p>}
            <p className="mt-2 text-center text-[13px] text-muted">{t("결제 페이지에서 한 번 더 확인해요. 가격은 부가세 포함이에요.")}</p>
          </article>
        ) : <div className="mt-4"><EmptyState title={t("체험을 찾을 수 없어요")} /></div>}
    </Screen>
  );
}

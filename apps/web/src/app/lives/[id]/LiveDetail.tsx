"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { LiveSession } from "@sotdam/shared";
import { ApiClientError, won, t } from "@sotdam/shared";
import { api } from "@/lib/api";
import { askLogin } from "@/lib/askLogin";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/hooks";
import { useCheckout } from "@/lib/checkout";
import { errorKind } from "@/lib/errors";
import { dateTimeText, level, minutesText } from "@/lib/format";
import { liveAccessLabel } from "@/lib/labels";
import { Cover } from "@/components/Cover";
import { SplitView } from "@/components/SplitView";
import { ConfirmCard } from "@/components/Cards";
import { Checklist, type CheckState } from "@/components/Checklist";
import { PrimaryButton, Screen, SecondaryButton, Tag } from "@/components/ui";
import { EmptyState, ErrorState, Skeleton } from "@/components/states";
import { ActionError, useAction } from "@/components/v3ui";
import { remainText, StatusPill, useNow } from "@/components/v4ui";
import { joinWindow, livePriceText } from "@/components/LiveCard";
import { TopBar } from "@/components/TopBar";
import { ShieldIcon } from "@/components/Icons";

export function LiveDetail({ id }: { id: number }) {
  const { user, ready } = useAuth();
  const q = useAsync(() => api.lives.get(id), [id, user?.id], ready && Number.isFinite(id));
  return (
    <Screen>
      <TopBar title={t("라이브")} backHref="/lives" />
      {!ready || q.loading ? <Skeleton className="mt-4 h-96" />
        : q.error ? <div className="mt-4">{errorKind(q.error) === "notfound" ? <EmptyState emoji="📺" title={t("라이브를 찾을 수 없어요")} body={t("취소됐거나 주소가 바뀌었을 수 있어요.")} /> : <ErrorState error={q.error} onRetry={q.reload} />}</div>
        : q.data ? <LiveBody live={q.data} onChanged={q.reload} /> : null}
    </Screen>
  );
}

function LiveBody({ live, onChanged }: { live: LiveSession; onChanged: () => void }) {
  const [l, setL] = useState(live);
  useEffect(() => setL(live), [live]);
  return (
    <div className="mt-2">
      <SplitView paneLabel={t("참석")} pane={<JoinPane l={l} onUpdate={(x) => { setL(x); }} onPaid={onChanged} />}>
        <article>
          <div className="relative aspect-[16/9] overflow-hidden rounded-[20px]">
            <Cover src={l.coverUrl} alt={l.title} iconSize={56} />
            {l.status === "LIVE" && <span className="absolute left-3 top-3 rounded-[9px] bg-sd-brand-weak px-3 py-1 text-[13px] font-bold text-[#80590a]">{t("● 방송 중")}</span>}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Tag>{level(l.level)}</Tag><Tag>{minutesText(l.minutes)}</Tag>
            {l.classId && <Link href={`/classes/${l.classId}`} className="inline-flex min-h-8 items-center rounded-[10px] bg-stone px-2.5 text-[13px] font-semibold underline">{t("클래스 라이브")}</Link>}
          </div>
          <h1 className="mt-3 text-[25px] font-semibold leading-[35px] tracking-[-0.9px]">{l.title}</h1>
          <p className="mt-1 text-[15px] text-muted">
            <Link href={`/creators/${encodeURIComponent(l.creator.handle)}`} className="font-semibold hover:underline">{l.creator.displayName}{l.creator.verified ? <ShieldIcon size={14} className="ml-1 inline align-[-2px] text-[#9a6b00]" /> : ""}</Link>
            {", "}{dateTimeText(l.startsAt)}
          </p>
          <p className="mt-4 whitespace-pre-line text-[16px] leading-7">{l.summary}</p>
          <ul className="mt-6 space-y-1 text-[14px] text-muted">
            <li>{l.capacity ? t("참석 신청 {n}명 / 정원 {c}명", { n: l.rsvpCount, c: l.capacity }) : t("참석 신청 {n}명", { n: l.rsvpCount })}</li>
            <li>{t("시작 30분 전에 알림을 보내요(신청한 사람).")}</li>
            <li>{t("라이브는 크리에이터가 쓰는 방송 서비스에서 열려요.")}</li>
            {l.includedInMaster && <li>{t("마스터 패스 구독자는 무료로 봐요.")}</li>}
            {l.classId && <li>{t("이 클래스를 산 사람은 무료로 봐요.")}</li>}
          </ul>
        </article>
      </SplitView>
    </div>
  );
}

function JoinPane({ l, onUpdate, onPaid }: { l: LiveSession; onUpdate: (l: LiveSession) => void; onPaid: () => void }) {
  const { user } = useAuth();
  const now = useNow(1000);
  const rsvp = useAction();
  const join = useAction();
  const checkout = useCheckout();
  const [confirm, setConfirm] = useState(false);
  const w = joinWindow(l, now);
  const start = new Date(l.startsAt).getTime();
  const locked = l.access === "LOCKED";
  const full = !!l.capacity && l.rsvpCount >= l.capacity && !l.rsvpByMe;

  async function toggleRsvp() {
    if (!user) { askLogin(); return; }
    const next = await rsvp.run(() => (l.rsvpByMe ? api.lives.cancelRsvp(l.id) : api.lives.rsvp(l.id)));
    if (next) onUpdate(next);
  }
  async function enter() {
    if (!user) { askLogin(); return; }
    const j = await join.run(() => api.lives.join(l.id));
    if (j?.url) window.open(j.url, "_blank", "noopener,noreferrer");
  }
  async function pay() {
    await checkout.start({ kind: "LIVE", liveId: l.id }, { loggedIn: !!user, onDone: () => { setConfirm(false); onPaid(); } });
  }
  const joinErr = join.error instanceof ApiClientError && join.error.body?.code === "NOT_READY"
    ? t("아직 입장할 수 없어요. 시작 10분 전부터 들어갈 수 있어요.") : null;

  // 진행 체크리스트: 신청 → (결제) → 입장 → 다시 보기
  const steps: { key: string; label: string; sub?: string; state: CheckState }[] = [
    { key: "rsvp", label: t("참석 신청"), sub: l.rsvpByMe ? t("신청했어요") : t("알림을 받으려면 신청해요"), state: l.rsvpByMe ? "done" : "current" },
    ...(l.priceKrw > 0 ? [{ key: "pay", label: t("결제"), sub: locked ? livePriceText(l) : liveAccessLabel[l.access], state: (locked ? (l.rsvpByMe ? "current" : "todo") : "done") as CheckState }] : []),
    { key: "join", label: t("입장"), sub: w.open ? t("지금 들어갈 수 있어요") : now < w.opens ? t("시작 10분 전부터, {remain}", { remain: remainText(start - now) }) : t("끝났어요"), state: (now >= w.ends || l.status === "ENDED" ? "done" : w.open && !locked ? "current" : "todo") as CheckState },
  ];

  if (l.status === "CANCELED") {
    return <section className="card p-[18px]"><p className="text-[18px] font-bold">{t("취소된 라이브예요")}</p><p className="mt-1 text-[15px] text-muted">{t("결제했다면 결제 수단으로 돌려받아요.")}</p></section>;
  }

  if (l.status === "ENDED") {
    return (
      <section className="card p-[18px]">
        <p className="text-[18px] font-bold">{t("끝난 라이브예요")}</p>
        {l.replayAvailable ? (
          <>
            <p className="mt-1 text-[15px] text-muted">{t("다시 보기가 준비돼 있어요.")}</p>
            <div className="mt-4">
              {l.replayLessonId && l.classId
                ? <PrimaryButton href={`/classes/${l.classId}/lessons/${l.replayLessonId}`}>{t("다시 보기")}</PrimaryButton>
                : locked
                  ? <PrimaryButton onClick={() => setConfirm(true)}>{t("{price} 결제하고 다시 보기", { price: won(l.priceKrw) })}</PrimaryButton>
                  : <PrimaryButton onClick={enter} disabled={join.busy}>{join.busy ? t("여는 중…") : t("다시 보기")}</PrimaryButton>}
            </div>
            <ActionError className="mt-2" error={join.error} planReason={t("결제하거나 마스터 패스가 있으면 다시 볼 수 있어요.")} />
          </>
        ) : <p className="mt-1 text-[15px] text-muted">{t("다시 보기가 아직 없어요. 연결되면 알림으로 알려 드려요.")}</p>}
        <PayConfirm open={confirm} l={l} busy={checkout.busy} error={checkout.error} onCancel={() => setConfirm(false)} onConfirm={pay} />
      </section>
    );
  }

  return (
    <section className="card p-[18px]">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[22px] font-extrabold">{livePriceText(l)}</p>
        {l.status === "LIVE" ? <StatusPill tone="dark">{t("● 방송 중")}</StatusPill> : <StatusPill>{remainText(start - now)}</StatusPill>}
      </div>
      {!locked && l.priceKrw > 0 && <p className="text-[14px] font-semibold text-[#80590a]">{liveAccessLabel[l.access]}</p>}
      <Checklist className="mt-4" items={steps} />
      <div className="mt-2 space-y-2">
        {locked ? (
          <PrimaryButton onClick={() => setConfirm(true)} disabled={checkout.busy}>{checkout.busy ? t("결제를 준비하는 중…") : t("{price} 결제하기", { price: won(l.priceKrw) })}</PrimaryButton>
        ) : (
          <PrimaryButton onClick={enter} disabled={!w.open || join.busy}>
            {join.busy ? t("입장 주소를 받는 중…") : w.open ? t("라이브 입장하기") : t("시작 10분 전부터 입장해요")}
          </PrimaryButton>
        )}
        <SecondaryButton onClick={toggleRsvp} disabled={rsvp.busy || full} className="w-full">
          {rsvp.busy ? t("처리하는 중…") : l.rsvpByMe ? t("참석 신청 취소") : full ? t("정원이 찼어요") : t("참석 신청(알림 받기)")}
        </SecondaryButton>
      </div>
      {joinErr ? <p role="alert" className="mt-2 font-semibold">{joinErr}</p> : <ActionError className="mt-2" error={join.error} planReason={t("이 라이브는 결제하거나 마스터 패스가 있어야 볼 수 있어요.")} />}
      <ActionError className="mt-2" error={rsvp.error} />
      {checkout.error && !confirm && <p role="alert" className="mt-2 font-semibold">{checkout.error}</p>}
      {l.includedInMaster && locked && <Link href="/pricing" className="mt-3 inline-flex min-h-12 items-center text-[14px] font-semibold underline">{t("마스터 패스면 무료로 봐요")}</Link>}
      <PayConfirm open={confirm} l={l} busy={checkout.busy} error={checkout.error} onCancel={() => setConfirm(false)} onConfirm={pay} />
    </section>
  );
}

function PayConfirm({ open, l, busy, error, onCancel, onConfirm }: { open: boolean; l: LiveSession; busy: boolean; error: string | null; onCancel: () => void; onConfirm: () => void }) {
  return (
    <ConfirmCard open={open} title={t("이 라이브를 결제할까요?")} confirmLabel={t("{price} 결제하기", { price: won(l.priceKrw) })} busy={busy} error={error}
      points={[
        `${l.title}, ${dateTimeText(l.startsAt)} (${minutesText(l.minutes)})`,
        t("결제하면 입장과 다시 보기(연결되면)를 쓸 수 있어요."),
        t("웹 결제 페이지에서 한 번 더 확인해요. 라이브가 취소되면 돌려받아요."),
      ]}
      onCancel={onCancel} onConfirm={onConfirm} />
  );
}

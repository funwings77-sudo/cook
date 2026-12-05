"use client";
import { useParams } from "next/navigation";
import { useState } from "react";
import { ApiClientError, type SponsorApplication } from "@sotdam/shared";
import { BusinessOnly } from "@/components/business-only";
import { Async, Badge, Button, Card, ConfirmDialog, Empty, LinkButton, Notice, PageHeader, ResultCard } from "@/components/ui";
import { rowBtn } from "@/components/v4";
import { api, errorCode, errorMessage, WEB_URL } from "@/lib/api";
import { startCheckout } from "@/lib/checkout";
import { dateLabel, dateTimeLabel, num, won } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";
import { briefStatusLabel, briefStatusTone, SPONSOR_CREATOR_SHARE, sponsorshipStatusLabel, sponsorshipStatusTone } from "@/lib/v4";

export default function BriefApplicationsPage() {
  return <BusinessOnly><Applications /></BusinessOnly>;
}

function isPaymentRequired(e: unknown) {
  return errorCode(e) === "PAYMENT_REQUIRED" || (e instanceof ApiClientError && e.status === 402);
}

function Applications() {
  const { id } = useParams<{ id: string }>();
  const bid = Number(id);
  const briefs = useLoad(() => api.studio.briefs(), []);
  const apps = useLoad(() => api.studio.briefApplications(bid), [bid]);
  const brief = briefs.data?.find((b) => b.id === bid);
  const [target, setTarget] = useState<{ app: SponsorApplication; accept: boolean }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [done, setDone] = useState<string>();

  const patch = (appId: number, status: SponsorApplication["status"]) =>
    apps.setData((prev) => (prev ?? []).map((a) => (a.id === appId ? { ...a, status } : a)));

  async function pay(app: SponsorApplication) {
    const intent = await startCheckout({ kind: "SPONSORSHIP", applicationId: app.id });
    if (intent.status === "DONE") { patch(app.id, "ACCEPTED"); setDone("결제가 끝나 협찬이 확정됐어요."); setTarget(undefined); briefs.reload(); }
    // DONE이 아니면 결제 페이지로 이동한다.
  }

  async function run() {
    if (!target) return;
    setBusy(true); setError(undefined); setDone(undefined);
    const { app, accept } = target;
    try {
      if (!accept) {
        const r = await api.studio.rejectApplication(app.id);
        patch(app.id, r.status);
        setTarget(undefined);
      } else if (app.status === "ACCEPTED_UNPAID") {
        await pay(app);
      } else {
        try {
          const r = await api.studio.acceptApplication(app.id);
          // 서버가 402 없이 돌려주면(이미 결제된 경우 등) 그대로 반영
          patch(app.id, r.status);
          setTarget(undefined);
        } catch (e) {
          if (!isPaymentRequired(e)) throw e;
          patch(app.id, "ACCEPTED_UNPAID");
          await pay(app);
        }
      }
    } catch (e) { setError(errorMessage(e)); }
    finally { setBusy(false); }
  }

  const fee = brief?.feeKrw ?? target?.app.brief.feeKrw ?? 0;

  return (
    <>
      <PageHeader
        title={brief ? `지원자 · ${brief.title}` : "협찬 지원자"}
        desc="크리에이터의 제안과 대표 레시피를 보고 수락하거나 거절해요. 수락하면 그 1명의 협찬비를 바로 결제해요."
        actions={<LinkButton href="/studio/briefs" className="min-h-12">공고 목록</LinkButton>}
      />
      {brief && (
        <div className="mb-4 flex flex-wrap items-center gap-2 text-[13px]">
          <Badge tone={briefStatusTone[brief.status]}>{briefStatusLabel[brief.status]}</Badge>
          <span>협찬비 {won(brief.feeKrw)}(1명)</span>
          <span className="text-muted">· 수락 {num(brief.acceptedCount)} / {num(brief.slots)}명 · 지원 마감 {dateLabel(brief.applyBy)} · 제출 기한 {dateLabel(brief.deliverBy)}</span>
        </div>
      )}
      {done && <div className="mb-4"><Notice tone="ok">{done}</Notice></div>}
      <Async state={apps} empty={(d) => (d.length === 0 ? <Empty title="아직 지원자가 없어요" desc="지원이 들어오면 여기에 보여요." /> : null)}>
        {(d) => (
          <div className="grid gap-3 lg:grid-cols-2">
            {d.map((a) => (
              <ResultCard
                key={a.id}
                title={a.creator.displayName}
                summary={`@${a.creator.handle} · ${dateTimeLabel(a.createdAt)} 지원`}
                badge={<Badge tone={sponsorshipStatusTone[a.status]}>{sponsorshipStatusLabel[a.status]}</Badge>}
                actions={<>
                  {a.status === "APPLIED" && <>
                    <Button className={rowBtn} variant="dark" onClick={() => { setTarget({ app: a, accept: true }); setError(undefined); }}>수락하고 결제</Button>
                    <Button className={rowBtn} variant="outline" onClick={() => { setTarget({ app: a, accept: false }); setError(undefined); }}>거절</Button>
                  </>}
                  {a.status === "ACCEPTED_UNPAID" && <>
                    <Button className={rowBtn} variant="primary" onClick={() => { setTarget({ app: a, accept: true }); setError(undefined); }}>협찬비 결제</Button>
                    <Button className={rowBtn} variant="outline" onClick={() => { setTarget({ app: a, accept: false }); setError(undefined); }}>거절</Button>
                  </>}
                </>}
              >
                <p className="whitespace-pre-line text-[14px] leading-relaxed">{a.pitch}</p>
                {a.sampleRecipeIds.length > 0 && (
                  <p className="mt-2 flex flex-wrap gap-2 text-[13px]">
                    <span className="text-muted">대표 레시피</span>
                    {a.sampleRecipeIds.map((rid) => (
                      <a key={rid} href={`${WEB_URL}/recipes/${rid}`} target="_blank" rel="noreferrer" className="inline-flex min-h-12 items-center rounded-full border border-line px-3 font-semibold hover:bg-stone">레시피 #{rid} ↗</a>
                    ))}
                  </p>
                )}
                {a.deliveredRecipe && (
                  <p className="mt-2 text-[13px]">제출한 레시피: <a className="font-semibold underline" href={`${WEB_URL}/recipes/${a.deliveredRecipe.slug || a.deliveredRecipe.id}`} target="_blank" rel="noreferrer">{a.deliveredRecipe.title} ↗</a></p>
                )}
              </ResultCard>
            ))}
          </div>
        )}
      </Async>

      <ConfirmDialog
        open={!!target}
        title={target?.accept ? (target.app.status === "ACCEPTED_UNPAID" ? "협찬비를 결제할까요?" : "이 지원을 수락할까요?") : "이 지원을 거절할까요?"}
        confirmLabel={target?.accept ? `${won(fee)} 결제하기` : "거절"}
        danger={!target?.accept}
        busy={busy}
        error={error}
        onConfirm={run}
        onClose={() => setTarget(undefined)}
        effects={target?.accept ? [
          `결제 화면으로 이동해 협찬비 ${won(fee)}을 결제해요.`,
          `결제가 끝나면 협찬이 확정되고, 크리에이터가 ${target ? dateLabel(target.app.brief.deliverBy) : ""}까지 레시피를 제출해요.`,
          `레시피가 검수를 통과하면 크리에이터에게 ${won(Math.round(fee * SPONSOR_CREATOR_SHARE))}(85%)가 정산돼요.`,
          "기한 안에 제출되지 않으면 자동으로 환불돼요.",
        ] : ["크리에이터에게 거절 알림이 가요.", "거절한 지원은 되돌릴 수 없어요."]}
      >
        <p><b>{target?.app.creator.displayName}</b> · {target?.app.brief.title}</p>
      </ConfirmDialog>
    </>
  );
}

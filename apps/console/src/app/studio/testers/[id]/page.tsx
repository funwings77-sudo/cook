"use client";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { BusinessOnly } from "@/components/business-only";
import { Async, Badge, Button, Card, ConfirmDialog, Empty, LinkButton, Notice, PageHeader } from "@/components/ui";
import { cx } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { dateLabel, dateTimeLabel, num } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";
import { testerAppLabel, testerAppTone, testerStatusLabel, testerStatusTone } from "@/lib/v4";

export default function TesterApplicantsPage() {
  return <BusinessOnly><Applicants /></BusinessOnly>;
}

function Applicants() {
  const { id } = useParams<{ id: string }>();
  const cid = Number(id);
  const campaigns = useLoad(() => api.studio.testerCampaigns(), []);
  const apps = useLoad(() => api.studio.testerApplicants(cid), [cid]);
  const campaign = campaigns.data?.find((c) => c.id === cid);
  const [picked, setPicked] = useState<number[]>([]);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [done, setDone] = useState<string>();

  const recruiting = campaign?.status === "RECRUITING";
  const slots = campaign?.slots ?? 0;
  const alreadySelected = (apps.data ?? []).filter((a) => a.status === "SELECTED" || a.status === "REVIEWED");
  const canPick = recruiting && alreadySelected.length === 0;

  useEffect(() => { setPicked([]); }, [cid]);

  function toggle(appId: number) {
    setPicked((p) => (p.includes(appId) ? p.filter((x) => x !== appId) : p.length >= slots ? p : [...p, appId]));
  }

  async function select() {
    setBusy(true); setError(undefined);
    try {
      const c = await api.studio.selectTesters(cid, picked);
      campaigns.setData((prev) => (prev ?? []).map((x) => (x.id === c.id ? c : x)));
      apps.reload();
      setConfirm(false); setPicked([]);
      setDone(`${num(picked.length)}명을 선정했어요. 선정된 분들께 배송지 입력 안내가 가요.`);
    } catch (e) { setError(errorMessage(e)); } finally { setBusy(false); }
  }

  return (
    <>
      <PageHeader
        title={campaign ? `지원자 · ${campaign.title}` : "체험단 지원자"}
        desc="지원자의 답을 보고 모집 인원 안에서 골라요. 선정은 한 번에 확정돼요."
        actions={<LinkButton href="/studio/testers" className="min-h-12">체험단 목록</LinkButton>}
      />
      {campaign && (
        <div className="mb-4 flex flex-wrap items-center gap-2 text-[13px]">
          <Badge tone={testerStatusTone[campaign.status]}>{testerStatusLabel[campaign.status]}</Badge>
          <span>{campaign.product.title}</span>
          <span className="text-muted">· 모집 {num(campaign.slots)}명 · 지원 마감 {dateLabel(campaign.applyBy)} · 리뷰 기한 {dateLabel(campaign.reviewBy)}</span>
        </div>
      )}
      <Notice tone="neutral" title="배송지 보호">
        배송지는 선정된 분이 직접 입력하고, 이 브랜드만 볼 수 있어요. 상품을 보내는 데만 써 주세요.
        캠페인이 끝나고(리뷰 기한) 30일 뒤 자동으로 지워져요.
      </Notice>
      {done && <div className="mt-3"><Notice tone="ok">{done}</Notice></div>}
      <div className="mt-4" />
      <Async state={apps} empty={(d) => (d.length === 0 ? <Empty title="아직 지원자가 없어요" desc="지원이 들어오면 여기에 보여요." /> : null)}>
        {(d) => (
          <div className="space-y-3">
            {canPick && (
              <div className="sticky top-16 z-10 flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-line bg-white px-4 py-3">
                <p className="text-[14px]"><b>{num(picked.length)}</b> / {num(slots)}명 골랐어요{picked.length >= slots && <span className="text-muted"> · 모집 인원만큼 골랐어요</span>}</p>
                <Button variant="primary" size="lg" disabled={picked.length === 0} onClick={() => { setConfirm(true); setError(undefined); }}>선정 확정</Button>
              </div>
            )}
            {!canPick && recruiting === false && alreadySelected.length === 0 && (
              <Notice tone="neutral">모집 중인 체험단만 선정할 수 있어요.</Notice>
            )}
            {d.map((a) => {
              const on = picked.includes(a.id);
              const disabled = !canPick || (!on && picked.length >= slots);
              const selected = a.status === "SELECTED" || a.status === "REVIEWED";
              return (
                <Card key={a.id} className={cx(on && "border-ink")}>
                  <div className="flex flex-wrap items-start gap-3">
                    {canPick && (
                      <label className="flex min-h-12 min-w-12 cursor-pointer items-center justify-center">
                        <input type="checkbox" className="size-5 accent-olive" checked={on} disabled={disabled} onChange={() => toggle(a.id)} aria-label={`${a.user.displayName} 선정`} />
                      </label>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-[15px] font-bold">{a.user.displayName}</p>
                        <Badge tone={testerAppTone[a.status]}>{testerAppLabel[a.status]}</Badge>
                        <span className="text-[12px] text-muted">{dateTimeLabel(a.createdAt)} 지원</span>
                      </div>
                      {a.campaign.questions.length > 0 ? (
                        <dl className="mt-2 space-y-2 text-[14px]">
                          {a.campaign.questions.map((q, i) => (
                            <div key={i}><dt className="text-[12px] font-semibold text-muted">{q}</dt><dd className="whitespace-pre-line">{a.answers[i] || <span className="text-muted">(답 없음)</span>}</dd></div>
                          ))}
                        </dl>
                      ) : <p className="mt-1 text-[13px] text-muted">질문 없이 지원했어요.</p>}
                      {selected && (
                        <div className="mt-3 rounded-[12px] border border-line bg-stone/50 p-3 text-[13px]">
                          <p className="font-bold">배송지</p>
                          {a.shipping ? (
                            <p className="mt-0.5">{a.shipping.name} · {a.shipping.phone}<br />{a.shipping.address}</p>
                          ) : <p className="mt-0.5 text-muted">아직 입력하지 않았거나, 보관 기간이 지나 지워졌어요.</p>}
                        </div>
                      )}
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </Async>

      <ConfirmDialog
        open={confirm}
        title={`${num(picked.length)}명을 선정할까요?`}
        confirmLabel="선정 확정"
        busy={busy}
        error={error}
        onConfirm={select}
        onClose={() => setConfirm(false)}
        effects={[
          "선정된 분들께 알림이 가고, 배송지를 입력하면 여기에서 볼 수 있어요.",
          "선정되지 않은 분들께도 결과가 알려져요.",
          "선정은 한 번만 할 수 있고, 되돌릴 수 없어요.",
        ]}
      >
        <p>{(apps.data ?? []).filter((a) => picked.includes(a.id)).map((a) => a.user.displayName).join(", ")}</p>
      </ConfirmDialog>
    </>
  );
}

"use client";

import Link from "next/link";
import { useState } from "react";
import type { TesterCampaign } from "@sotdam/shared";
import { t } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/hooks";
import { errorKind, errorMessage } from "@/lib/errors";
import { dateText } from "@/lib/format";
import { testerAppStatusLabel, testerCampaignStatusLabel } from "@/lib/labels";
import { Cover } from "@/components/Cover";
import { SplitView } from "@/components/SplitView";
import { ConfirmCard, ResultCard } from "@/components/Cards";
import { Field, PrimaryButton, Screen, SecondaryButton, inputCls } from "@/components/ui";
import { EmptyState, ErrorState, LoginPrompt, Skeleton } from "@/components/states";
import { ActionError, useAction } from "@/components/v3ui";
import { AdLabel, StatusPill } from "@/components/v4ui";
import { TopBar } from "@/components/TopBar";

export function TesterDetail({ id }: { id: number }) {
  const { user, ready } = useAuth();
  const q = useAsync(() => api.testers.get(id), [id, user?.id], ready && Number.isFinite(id));
  return (
    <Screen>
      <TopBar title={t("체험단")} backHref="/testers" />
      {!ready || q.loading ? <Skeleton className="mt-4 h-96" />
        : q.error ? <div className="mt-4">{errorKind(q.error) === "notfound" ? <EmptyState emoji="📦" title={t("모집을 찾을 수 없어요")} body={t("끝났거나 내려간 모집일 수 있어요.")} /> : <ErrorState error={q.error} onRetry={q.reload} />}</div>
        : q.data ? (
          <div className="mt-2">
            <SplitView paneLabel={t("지원하기")} pane={<Apply c={q.data} onApplied={q.reload} />}>
              <article>
                <div className="relative aspect-[4/3] overflow-hidden rounded-[20px]">
                  <Cover src={q.data.product.imageUrl} alt={q.data.product.title} iconSize={56} />
                  <AdLabel className="absolute left-3 top-3" />
                </div>
                <div className="mt-4 flex flex-wrap gap-1.5"><StatusPill tone={q.data.status === "RECRUITING" ? "dark" : "plain"}>{testerCampaignStatusLabel[q.data.status]}</StatusPill></div>
                <h1 className="mt-2 text-[25px] font-semibold leading-[35px] tracking-[-0.9px]">{q.data.title}</h1>
                <p className="mt-1 text-[15px] text-muted">{q.data.brand.displayName}, <Link href={`/shop/${q.data.product.id}`} className="underline">{q.data.product.title}</Link></p>
                <p className="mt-4 whitespace-pre-line text-[16px] leading-7">{q.data.description}</p>
                <dl className="mt-6 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 card p-[18px] text-[15px]">
                  <dt className="text-muted">{t("모집")}</dt><dd>{t("{n}명 (지원 {applicants}명)", { n: q.data.slots, applicants: q.data.applicants })}</dd>
                  <dt className="text-muted">{t("지원 마감")}</dt><dd>{dateText(q.data.applyBy)}</dd>
                  <dt className="text-muted">{t("리뷰 마감")}</dt><dd>{dateText(q.data.reviewBy)}</dd>
                </dl>
                <p className="mt-4 text-[13px] text-muted">{t("선정되면 배송지를 적어요. 배송지는 이 브랜드만 보고, 캠페인이 끝나고 30일 뒤 지워져요.")}</p>
              </article>
            </SplitView>
          </div>
        ) : null}
    </Screen>
  );
}

function Apply({ c, onApplied }: { c: TesterCampaign; onApplied: () => void }) {
  const { user } = useAuth();
  const [answers, setAnswers] = useState<string[]>(() => c.questions.map(() => ""));
  const [confirm, setConfirm] = useState(false);
  const act = useAction();
  const [done, setDone] = useState(false);

  if (!user) return <LoginPrompt what={t("체험단에 지원할 수 있어요")} next={`/testers/${c.id}`} />;
  if (c.myApplication || done) {
    const st = c.myApplication?.status ?? "APPLIED";
    return (
      <ResultCard emoji="📮" title={testerAppStatusLabel[st]}
        summary={st === "SELECTED" ? t("배송지를 적어 주세요. 상품을 받은 뒤 리뷰를 남겨요.") : st === "APPLIED" ? t("선정 결과는 알림으로 알려 드려요.") : undefined}
        actions={<SecondaryButton href="/me/testers" className="w-full">{t("내 체험단 보기")}</SecondaryButton>} />
    );
  }
  if (c.status !== "RECRUITING") return <section className="card p-[18px]"><p className="font-bold">{t("지원을 받지 않는 모집이에요.")}</p></section>;

  const ready = answers.every((a) => a.trim().length >= 2);
  async function submit() {
    const r = await act.run(() => api.testers.apply(c.id, answers.map((a) => a.trim())));
    if (r) { setConfirm(false); setDone(true); onApplied(); }
  }
  return (
    <section className="card p-[18px]">
      <h2 className="text-[19px] font-semibold leading-[27px] tracking-[-0.6px]">{t("지원하기")}</h2>
      <div className="mt-3 space-y-4">
        {c.questions.map((qq, i) => (
          <Field key={i} label={`${i + 1}. ${qq}`}>
            <textarea value={answers[i]} rows={3} maxLength={500} onChange={(e) => setAnswers((a) => a.map((x, j) => (j === i ? e.target.value : x)))}
              className={`${inputCls} h-auto py-3`} />
          </Field>
        ))}
      </div>
      <div className="mt-4"><PrimaryButton onClick={() => setConfirm(true)} disabled={!ready}>{t("지원하기")}</PrimaryButton></div>
      {!ready && c.questions.length > 0 && <p className="mt-2 text-[13px] text-muted">{t("질문에 모두 답해 주세요.")}</p>}
      <ConfirmCard open={confirm} title={t("이대로 지원할까요?")} confirmLabel={t("지원하기")} busy={act.busy} error={act.error ? errorMessage(act.error) : null}
        points={[
          t("{brand}에 답변과 내 이름이 전해져요.", { brand: c.brand.displayName }),
          t("선정 결과는 {date} 뒤 알림으로 알려 드려요.", { date: dateText(c.applyBy) }),
          t("선정되면 배송지를 적어요. 브랜드만 보고 캠페인 종료 30일 뒤 지워져요."),
          t("리뷰는 {date}까지 남겨 주세요. 리뷰에는 '체험단' 표시가 붙어요.", { date: dateText(c.reviewBy) }),
        ]}
        onCancel={() => setConfirm(false)} onConfirm={submit} />
      <ActionError className="mt-2" error={confirm ? null : act.error} />
    </section>
  );
}

"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { Job } from "@sotdam/shared";
import { regionLabel, t } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/hooks";
import { errorKind } from "@/lib/errors";
import { dateText } from "@/lib/format";
import { employmentLabel, jobRoleLabel } from "@/lib/labels";
import { PrimaryButton, Screen, SectionTitle, Tag, inputCls } from "@/components/ui";
import { SplitView } from "@/components/SplitView";
import { ConfirmCard, ResultCard } from "@/components/Cards";
import { EmptyState, ErrorState, Skeleton } from "@/components/states";
import { ActionError, useAction } from "@/components/v3ui";
import { ReportButton } from "@/components/ReportSheet";
import { TopBar } from "@/components/TopBar";

export function JobClient({ id }: { id: number }) {
  const { user, ready } = useAuth();
  const q = useAsync(() => api.jobs.get(id), [id, user?.id], ready && Number.isFinite(id));
  const j = q.data;
  return (
    <Screen>
      <TopBar title={t("채용 공고")} backHref="/jobs" />
      {!ready || q.loading ? <Skeleton className="mt-4 h-96" />
        : q.error ? <div className="mt-4">{errorKind(q.error) === "notfound" ? <EmptyState emoji="💼" title={t("공고를 찾을 수 없어요")} body={t("마감됐거나 내려간 공고일 수 있어요.")} /> : <ErrorState error={q.error} onRetry={q.reload} />}</div>
        : j ? (
          <div className="mt-2">
            <SplitView paneLabel={t("지원하기")} pane={<Apply job={j} />}>
              <article>
                <div className="flex flex-wrap gap-2">
                  {j.featured && <Tag className="bg-tile-butter">{t("추천 공고")}</Tag>}
                  <Tag>{jobRoleLabel[j.role]}</Tag><Tag>{employmentLabel[j.employment]}</Tag><Tag>{regionLabel(j.region)}</Tag>
                </div>
                <h1 className="mt-3 font-serif text-[28px] font-bold leading-tight">{j.title}</h1>
                <p className="mt-1 text-[15px] text-muted">{j.studio.name} · {j.salaryText}{j.closesAt ? ` · ${t("{date} 마감", { date: dateText(j.closesAt) })}` : ""}</p>
                {j.status !== "OPEN" && <p className="mt-3 rounded-[14px] bg-stone px-4 py-3 font-semibold">{t("지금은 지원을 받지 않는 공고예요.")}</p>}
                <SectionTitle>{t("하는 일")}</SectionTitle>
                <p className="whitespace-pre-line text-[16px] leading-7">{j.description}</p>
                {j.requirements.length > 0 && <><SectionTitle>{t("이런 분을 찾아요")}</SectionTitle><ul className="list-disc space-y-1 pl-5 text-[16px]">{j.requirements.map((r, i) => <li key={i}>{r}</li>)}</ul></>}
                {j.benefits.length > 0 && <><SectionTitle>{t("함께하면")}</SectionTitle><ul className="list-disc space-y-1 pl-5 text-[16px]">{j.benefits.map((r, i) => <li key={i}>{r}</li>)}</ul></>}
                <p className="mt-6 text-[13px] text-muted">{t("공고 내용은 사업자가 올렸어요. 근로 조건은 꼭 계약서로 확인해요.")}</p>
                <div className="mt-2 flex justify-end"><ReportButton targetType="JOB" targetId={j.id} label={t("이 공고 신고하기")} /></div>
              </article>
            </SplitView>
          </div>
        ) : null}
    </Screen>
  );
}

function Apply({ job }: { job: Job }) {
  const { user } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const certs = useAsync(() => api.learning.myCertificates(), [user?.id], !!user);
  const [message, setMessage] = useState("");
  const [portfolio, setPortfolio] = useState("");
  const [codes, setCodes] = useState<string[]>([]);
  const [confirm, setConfirm] = useState(false);
  const [applied, setApplied] = useState(!!job.appliedByMe);
  const act = useAction();
  useEffect(() => setApplied(!!job.appliedByMe), [job.appliedByMe]);

  if (applied) {
    return <ResultCard emoji="📨" title={t("지원했어요")} summary={t("사업자가 확인하면 알림으로 알려 드려요.")} actions={<Link href="/me/applications" className="inline-flex min-h-12 items-center justify-center rounded-[18px] bg-stone font-bold">{t("내 지원 내역")}</Link>} />;
  }
  if (job.status !== "OPEN") return null;
  if (!user) {
    return (
      <section className="rounded-[18px] glass p-5">
        <h2 className="font-extrabold">{t("지원하기")}</h2>
        <p className="mt-1 text-[15px] text-muted">{t("로그인하면 수료 확인서와 함께 지원할 수 있어요.")}</p>
        <div className="mt-3"><PrimaryButton onClick={() => router.push(`/login?next=${encodeURIComponent(pathname ?? "/jobs")}`)}>{t("로그인하고 지원하기")}</PrimaryButton></div>
      </section>
    );
  }
  async function send() {
    const r = await act.run(() => api.jobs.apply(job.id, { message: message.trim(), portfolioUrl: portfolio.trim() || undefined, certificateCodes: codes.length ? codes : undefined }));
    setConfirm(false);
    if (r) setApplied(true);
  }
  return (
    <section className="rounded-[18px] glass p-5">
      <h2 className="font-extrabold">{t("지원하기")}</h2>
      <form onSubmit={(e) => { e.preventDefault(); setConfirm(true); }} className="mt-3 space-y-3">
        <label className="block"><span className="mb-1 block text-[15px] font-bold">{t("자기소개")}</span>
          <textarea required rows={5} maxLength={2000} value={message} onChange={(e) => setMessage(e.target.value)} placeholder={t("해 온 일과 하고 싶은 일을 적어요")}
            className="w-full rounded-[14px] border border-line bg-stone p-3 text-[16px] outline-none focus:border-fg" /></label>
        <label className="block"><span className="mb-1 block text-[15px] font-bold">{t("포트폴리오 링크(선택)")}</span>
          <input className={inputCls} type="url" value={portfolio} onChange={(e) => setPortfolio(e.target.value)} placeholder="https://" /></label>
        <fieldset>
          <legend className="mb-1 text-[15px] font-bold">{t("수료 확인서 붙이기(선택)")}</legend>
          {certs.loading ? <Skeleton className="h-12" /> : !certs.data?.length ? <p className="text-[14px] text-muted">{t("받은 수료 확인서가 없어요.")}</p> : (
            <ul>
              {certs.data.map((c) => (
                <li key={c.code}>
                  <label className="flex min-h-12 cursor-pointer items-center gap-3">
                    <input type="checkbox" className="h-5 w-5" checked={codes.includes(c.code)} onChange={() => setCodes((xs) => (xs.includes(c.code) ? xs.filter((x) => x !== c.code) : [...xs, c.code]))} />
                    <span className="text-[15px]">{c.classTitle} <span className="text-muted">· {c.creatorName}</span></span>
                  </label>
                </li>
              ))}
            </ul>
          )}
        </fieldset>
        <ActionError error={act.error} />
        <PrimaryButton type="submit" disabled={!message.trim()}>{t("지원서 보내기")}</PrimaryButton>
      </form>
      <ConfirmCard open={confirm} title={t("지원서를 보낼까요?")} confirmLabel={t("보내기")} busy={act.busy}
        points={[t("‘{name}’에 이름·이메일과 자기소개가 전해져요.", { name: job.studio.name }), codes.length ? t("수료 확인서 {n}개를 함께 보내요.", { n: codes.length }) : t("수료 확인서는 붙이지 않아요."), t("보낸 지원서는 고칠 수 없어요.")]}
        onCancel={() => setConfirm(false)} onConfirm={send} />
    </section>
  );
}

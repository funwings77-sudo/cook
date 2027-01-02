"use client";

import { getLocale, t } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { errorKind } from "@/lib/errors";
import { dateText, minutesText } from "@/lib/format";
import { Screen } from "@/components/ui";
import { EmptyState, ErrorState, Skeleton } from "@/components/states";
import { TopBar } from "@/components/TopBar";

/** 공개 확인 페이지: 누구나 코드로 수료 확인서를 확인할 수 있다. */
export function CertificateClient({ code }: { code: string }) {
  const q = useAsync(() => api.learning.verify(code), [code]);
  const c = q.data;
  return (
    <Screen className="max-w-2xl">
      <TopBar title={t("수료 확인서")} className="print:hidden" />
      {q.loading ? <Skeleton className="mt-2 h-96" />
        : q.error ? (errorKind(q.error) === "notfound"
          ? <EmptyState emoji="🔍" title={t("확인할 수 없는 확인서예요")} body={t("코드를 다시 확인해 주세요. 지워졌거나 잘못된 코드일 수 있어요.")} />
          : <ErrorState error={q.error} onRetry={q.reload} />)
        : c ? (
          <>
            <article className="rounded-[24px] border border-line p-8 text-center print:border-black">
              <p className="text-[14px] font-bold tracking-widest text-muted">{t("솥담 수료 확인서")}</p>
              <h1 className="mt-4 text-[25px] font-semibold leading-[35px] tracking-[-0.9px]">{c.userName}</h1>
              <p className="mt-3 text-[17px]">{t("위 사람은")} <b>{c.creatorName}</b>{t("의 클래스")}</p>
              <p className="mt-1 text-[22px] font-bold">「{c.classTitle}」</p>
              <p className="mt-1 text-[17px]">{t("를 모두 마쳤음을 확인합니다.")}</p>
              <dl className="mx-auto mt-6 grid max-w-xs grid-cols-2 gap-y-1 text-left text-[15px]">
                <dt className="text-muted">{t("발급일")}</dt><dd className="font-semibold">{dateText(c.issuedAt)}</dd>
                <dt className="text-muted">{t("강의")}</dt><dd className="font-semibold">{t("{n}강", { n: c.lessons })}, {minutesText(c.minutes)}</dd>
                <dt className="text-muted">{t("확인 코드")}</dt><dd className="font-mono font-semibold">{c.code}</dd>
              </dl>
              <p className="mt-6 text-[13px] text-muted">{(getLocale() === "ko" && c.notice) || t("솥담 수료 확인서이며 국가·민간 공인 자격이 아니에요.")}</p>
            </article>
            <p className="mt-3 text-center text-[13px] text-muted">{t("이 페이지 주소로 누구나 확인할 수 있어요.")}</p>
            <div className="mt-4 flex justify-center print:hidden">
              <button type="button" onClick={() => window.print()} className="min-h-12 rounded-[15px] border border-line bg-white px-6 font-bold">{t("인쇄하기")}</button>
            </div>
          </>
        ) : null}
    </Screen>
  );
}

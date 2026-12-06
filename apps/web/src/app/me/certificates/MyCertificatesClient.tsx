"use client";

import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/hooks";
import { dateText } from "@/lib/format";
import { Screen, SecondaryButton } from "@/components/ui";
import { EmptyState, ErrorState, LoginPrompt, Skeleton } from "@/components/states";
import { t } from "@sotdam/shared";
import { PageHead } from "@/components/v3ui";

export function MyCertificatesClient() {
  const { user, ready } = useAuth();
  const q = useAsync(() => api.learning.myCertificates(), [user?.id], ready && !!user);
  const [copied, setCopied] = useState<string | null>(null);
  async function copy(code: string) {
    const url = `${window.location.origin}/certificates/${encodeURIComponent(code)}`;
    try { await navigator.clipboard.writeText(url); setCopied(code); } catch { setCopied(null); window.prompt(t("주소를 복사해 주세요"), url); }
  }
  return (
    <Screen className="max-w-2xl">
      <PageHead title={t("수료 확인서")} back="/me" soft={t("클래스를 마치고 받은")} strong={t("수료 확인서")} sub={t("클래스를 모두 마치면 받는 솥담 확인서예요. 공인 자격은 아니에요.")} />
      <div className="mt-6">
        {!ready ? <Skeleton className="h-48" /> : !user ? <LoginPrompt what={t("받은 수료 확인서를 볼 수 있어요")} next="/me/certificates" />
          : q.loading ? <Skeleton className="h-48" /> : q.error ? <ErrorState error={q.error} onRetry={q.reload} />
          : !q.data?.length ? <EmptyState emoji="🎓" title={t("아직 받은 확인서가 없어요")} body={t("클래스의 강의를 모두 보고 과제를 통과하면 받을 수 있어요.")} action={<SecondaryButton href="/classes">{t("클래스 보기")}</SecondaryButton>} />
          : (
            <ul className="divide-y divide-line rounded-[18px] glass">
              {q.data.map((c) => (
                <li key={c.code} className="flex flex-wrap items-center gap-2 px-4 py-3">
                  <Link href={`/certificates/${encodeURIComponent(c.code)}`} className="min-w-0 flex-1">
                    <span className="block font-serif font-bold">{c.classTitle}</span>
                    <span className="block text-[13px] text-muted">{c.creatorName} · {dateText(c.issuedAt)} · {c.code}</span>
                  </Link>
                  <button type="button" onClick={() => copy(c.code)} className="min-h-12 px-3 text-[14px] font-bold">{copied === c.code ? t("복사했어요") : t("주소 복사")}</button>
                </li>
              ))}
            </ul>
          )}
      </div>
    </Screen>
  );
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { loginHref } from "@/lib/askLogin";
import { errorKind, errorMessage } from "@/lib/errors";
import { t } from "@sotdam/shared";

export function Skeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden className={`skeleton rounded-[18px] ${className}`} />;
}

export function CardGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-3" aria-busy="true" aria-label={t("불러오는 중이에요")}>
      {Array.from({ length: count }).map((_, i) => (
        <Skeleton key={i} className="aspect-[4/5] rounded-[18px]" />
      ))}
    </div>
  );
}

/** 서버가 꺼져 있거나 오류가 날 때 보여 주는 친절한 안내. */
export function ErrorState({ error, onRetry, compact }: { error: unknown; onRetry?: () => void; compact?: boolean }) {
  const pathname = usePathname();
  const kind = errorKind(error);
  const title = kind === "offline" ? t("서버에 연결할 수 없어요") : kind === "unauthorized" ? t("로그인이 필요해요") : t("잠깐 문제가 생겼어요");
  const body = kind === "offline" ? t("인터넷이 연결되어 있는지 보고, 조금 뒤에 다시 해 봐요.") : errorMessage(error);
  return (
    <div role="alert" className={`glass rounded-[18px] text-center ${compact ? "p-5" : "px-6 py-10"}`}>
      <div aria-hidden className="mx-auto mb-3 text-4xl">{kind === "offline" ? "🍳" : "🥄"}</div>
      <p className="text-[17px] font-extrabold">{title}</p>
      <p className="mt-1 text-[15px] text-muted">{body}</p>
      <div className="mt-4 flex justify-center gap-2">
        {kind === "unauthorized" ? (
          <Link href={loginHref(pathname ?? "/")} className="inline-flex min-h-12 items-center rounded-full bg-sage px-6 font-bold text-on-sage">{t("로그인하기")}</Link>
        ) : onRetry ? (
          <button type="button" onClick={onRetry} className="min-h-12 rounded-full bg-sage px-6 font-bold text-on-sage">{t("다시 해 보기")}</button>
        ) : null}
      </div>
    </div>
  );
}

export function EmptyState({ emoji = "🥣", title, body, action }: { emoji?: string; title: string; body?: string; action?: React.ReactNode }) {
  return (
    <div className="glass rounded-[18px] px-6 py-10 text-center">
      <div aria-hidden className="mx-auto mb-3 text-4xl">{emoji}</div>
      <p className="text-[17px] font-extrabold">{title}</p>
      {body && <p className="mt-1 text-[15px] text-muted">{body}</p>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

export function LoginPrompt({ what, next }: { what: string; next?: string }) {
  return (
    <EmptyState emoji="🔑" title={t("로그인하면 {what}", { what })} body={t("이메일로 금방 가입할 수 있어요.")}
      action={<Link href={`/login${next ? `?next=${encodeURIComponent(next)}` : ""}`} className="inline-flex min-h-12 items-center rounded-full bg-sage px-6 font-bold text-on-sage">{t("로그인하기")}</Link>} />
  );
}

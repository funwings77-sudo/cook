"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { errorKind, errorMessage } from "@/lib/errors";
import { Field, Headline, PrimaryButton, Screen, TopBar, inputCls } from "@/components/ui";
import { dropCurrent, finishLogin } from "@/components/TopBar";
import { PasswordInput } from "@/components/PasswordInput";
import { SnsLogin } from "@/components/SnsLogin";
import { t } from "@sotdam/shared";
import { PotIcon } from "@/components/Icons";

export function safeNext(n: string | null): string {
  return n && n.startsWith("/") && !n.startsWith("//") ? n : "/";
}

export function LoginForm() {
  const router = useRouter();
  const next = safeNext(useSearchParams().get("next"));
  const { signIn } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(null);
    try {
      signIn(await api.auth.login({ email: email.trim(), password }));
      finishLogin(router, next);
    } catch (e) {
      setErr(errorKind(e) === "unauthorized" ? t("이메일이나 비밀번호가 맞지 않아요.") : errorMessage(e));
    } finally { setBusy(false); }
  }

  return (
    <Screen className="max-w-md">
      <TopBar title={t("로그인")} />
      <div className="mb-1 mt-5 pt-1.5">
        <span aria-hidden className="mb-4 flex h-[60px] w-[60px] items-center justify-center rounded-[19px] bg-sd-brand-weak"><PotIcon size={29} /></span>
        <Headline soft={t("다시 만나서")} strong={t("반가워요")} />
        <p className="mt-1.5 text-[15px] leading-[23px] text-muted">{t("로그인하면 저장한 레시피와 가진 재료를 어디서나 볼 수 있어요.")}</p>
      </div>
      <form onSubmit={submit} className="mt-[22px] space-y-3.5">
        <Field label={t("이메일")}><input className={inputCls} type="email" placeholder="name@example.com" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <Field label={t("비밀번호")}><PasswordInput autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        {err && <p role="alert" className="text-[15px] font-semibold">{err}</p>}
        <PrimaryButton type="submit" disabled={busy}>{busy ? t("들어가는 중…") : t("로그인")}</PrimaryButton>
      </form>
      <p className="mt-3 flex min-h-11 items-center justify-center gap-1.5 text-[15px] text-muted">
        {t("처음이에요?")} <Link href={`/signup${next !== "/" ? `?next=${encodeURIComponent(next)}` : ""}`} replace onClick={dropCurrent} className="inline-flex min-h-11 items-center font-semibold text-fg">{t("가입하기")}</Link>
      </p>
      <SnsLogin next={next} />
    </Screen>
  );
}

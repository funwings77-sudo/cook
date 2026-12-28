"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { errorKind, errorMessage } from "@/lib/errors";
import { Field, PrimaryButton, Screen, inputCls } from "@/components/ui";
import { dropCurrent, finishLogin } from "@/components/TopBar";
import { PageHead } from "@/components/v3ui";
import { PasswordInput } from "@/components/PasswordInput";
import { SnsLogin } from "@/components/SnsLogin";
import { t } from "@sotdam/shared";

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
      <PageHead title={t("로그인")} soft={t("다시 만나서")} strong={t("반가워요")} sub={t("로그인하면 저장한 레시피와 가진 재료를 어디서나 볼 수 있어요.")} />
      <form onSubmit={submit} className="mt-6 space-y-4">
        <Field label={t("이메일")}><input className={inputCls} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <Field label={t("비밀번호")}><PasswordInput autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        {err && <p role="alert" className="text-[15px] font-semibold">{err}</p>}
        <PrimaryButton type="submit" disabled={busy}>{busy ? t("들어가는 중…") : t("로그인")}</PrimaryButton>
      </form>
      <SnsLogin next={next} />
      <p className="mt-6 text-center text-[15px] text-muted">
        {t("처음이에요?")} <Link href={`/signup${next !== "/" ? `?next=${encodeURIComponent(next)}` : ""}`} replace onClick={dropCurrent} className="font-bold text-fg underline">{t("가입하기")}</Link>
      </p>
    </Screen>
  );
}

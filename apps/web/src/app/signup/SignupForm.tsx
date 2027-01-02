"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { errorMessage } from "@/lib/errors";
import { CONSOLE_URL } from "@/lib/config";
import { Field, PrimaryButton, Screen, inputCls } from "@/components/ui";
import { safeNext } from "../login/LoginForm";
import { PageHead } from "@/components/v3ui";
import { PasswordInput } from "@/components/PasswordInput";
import { SnsLogin } from "@/components/SnsLogin";
import { t } from "@sotdam/shared";
import { loginHref } from "@/lib/askLogin";
import { dropCurrent, finishLogin } from "@/components/TopBar";
import { AgeConsent } from "@/components/AgeConsent";

export function SignupForm() {
  const router = useRouter();
  const next = safeNext(useSearchParams().get("next"));
  const { signIn } = useAuth();
  const [displayName, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [over14, setOver14] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 8) { setErr(t("비밀번호는 8글자 이상으로 해요.")); return; }
    if (!over14) { setErr(t("만 14세 이상인지 확인해 주세요.")); return; }
    setBusy(true); setErr(null);
    try {
      signIn(await api.auth.signup({ email: email.trim(), password, displayName: displayName.trim(), over14 }));
      finishLogin(router, next);
    } catch (e) { setErr(errorMessage(e)); }
    finally { setBusy(false); }
  }

  return (
    <Screen className="max-w-md">
      <PageHead title={t("가입하기")} soft={t("무료로")} strong={t("솥담에 가입해요")} sub={t("가입은 무료예요. 저장, 내 주방, 발효 기록을 쓸 수 있어요.")} />
      <form onSubmit={submit} className="mt-[22px] space-y-3.5">
        <Field label={t("이름(별명)")}><input className={inputCls} autoComplete="nickname" required maxLength={20} value={displayName} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label={t("이메일")}><input className={inputCls} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <Field label={t("비밀번호")} hint={t("8글자 이상")}><PasswordInput autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        <AgeConsent checked={over14} onChange={setOver14} />
        {err && <p role="alert" className="text-[15px] font-semibold">{err}</p>}
        <PrimaryButton type="submit" disabled={busy}>{busy ? t("만드는 중…") : t("가입하기")}</PrimaryButton>
      </form>
      <SnsLogin next={next} over14={over14} />

      <div className="card mt-[26px] p-[18px]">
        <p className="font-bold">{t("레시피를 올리거나 가게를 운영해요?")}</p>
        <p className="mt-1 text-[15px] text-muted">{t("크리에이터 스튜디오에서 레시피·클래스·상품을 올리고 정산을 받을 수 있어요.")}</p>
        <a href={`${CONSOLE_URL}/signup`} className="mt-3 inline-flex min-h-12 items-center rounded-[15px] border border-line bg-white px-5 font-semibold">{t("크리에이터·사업자로 시작 →")}</a>
      </div>

      <p className="mt-6 text-center text-[15px] text-muted">
        {t("이미 가입했어요?")} <Link href={next !== "/" ? loginHref(next) : "/login"} replace onClick={dropCurrent} className="font-bold text-fg underline">{t("로그인")}</Link>
      </p>
    </Screen>
  );
}

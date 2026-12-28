"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { t } from "@sotdam/shared";
import { api } from "@/lib/api";
import { loginHref } from "@/lib/askLogin";
import { useAuth } from "@/lib/auth";
import { OAUTH_VERIFIER_KEY, startOAuth } from "@/components/SnsLogin";
import { Screen, buttonCls } from "@/components/ui";
import { PageHead } from "@/components/v3ui";
import { safeNext } from "../LoginForm";
import { AgeConsent } from "@/components/AgeConsent";

/** 서버가 #code=… 또는 #error=… 로 돌려보낸다. code 를 이 탭의 verifier 와 함께 로그인 토큰으로 바꾼다. */
const ERRORS: Record<string, () => string> = {
  cancelled: () => t("로그인을 취소했어요."),
  expired: () => t("로그인 시간이 지났어요. 다시 시도해 주세요."),
  suspended: () => t("이용이 정지된 계정이에요. 고객센터에 문의해 주세요."),
  failed: () => t("SNS 로그인에 실패했어요. 잠시 뒤 다시 시도해 주세요."),
};

export function SnsCallback() {
  const router = useRouter();
  const { signIn } = useAuth();
  const [err, setErr] = useState<string | null>(null);
  // 처음 가입하는 SNS 계정인데 만 14세 이상 확인이 없어 돌아온 경우: 확인 뒤 같은 서비스로 다시 시작
  const [age, setAge] = useState<{ provider: string; next: string } | null>(null);
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [back, setBack] = useState("/"); // 다시 로그인해도 가려던 화면을 잊지 않게
  const done = useRef(false);

  useEffect(() => {
    if (done.current) return;
    done.current = true;
    const h = new URLSearchParams(window.location.hash.slice(1));
    // 주소창 · 방문 기록에 code 를 남기지 않는다
    window.history.replaceState(null, "", window.location.pathname);
    const next = safeNext(h.get("next"));
    setBack(next);
    const code = h.get("code");
    const verifier = sessionStorage.getItem(OAUTH_VERIFIER_KEY);
    sessionStorage.removeItem(OAUTH_VERIFIER_KEY);
    const error = h.get("error");
    const provider = h.get("provider");
    if (error === "age" && provider && /^[a-z]+$/.test(provider)) {
      setAge({ provider, next });
      return;
    }
    if (error || !code || !verifier) {
      setErr((ERRORS[error ?? "expired"] ?? ERRORS.failed)());
      return;
    }
    api.auth.oauthExchange({ code, verifier })
      .then((res) => { signIn(res); router.replace(next); })
      .catch(() => setErr(ERRORS.expired()));
  }, [router, signIn]);

  if (age) {
    return (
      <Screen className="max-w-md">
        <PageHead title={t("가입하기")} soft={t("처음 오셨네요")} strong={t("가입 전에 확인해 주세요")} sub={t("솥담은 만 14세 이상만 가입할 수 있어요.")} />
        <AgeConsent checked={checked} onChange={setChecked} />
        <button
          type="button"
          disabled={!checked || busy}
          onClick={() => { setBusy(true); startOAuth(age.provider, age.next, true).catch(() => setBusy(false)); }}
          className={buttonCls("brandSolid", "large", "sd-press mt-6 w-full")}
        >
          {busy ? t("이동하는 중…") : t("확인하고 가입하기")}
        </button>
        <Link href={loginHref(age.next)} className={buttonCls("neutralOutline", "large", "sd-press mt-3 w-full")}>{t("취소")}</Link>
      </Screen>
    );
  }

  return (
    <Screen className="max-w-md">
      {err ? (
        <>
          <PageHead title={t("로그인")} soft={t("앗,")} strong={t("로그인하지 못했어요")} sub={err} />
          <Link href={loginHref(back)} className={buttonCls("brandSolid", "large", "sd-press mt-6 w-full")}>{t("다시 로그인하기")}</Link>
        </>
      ) : (
        <p role="status" className="mt-24 text-center text-t5 font-bold">{t("들어가는 중…")}</p>
      )}
    </Screen>
  );
}

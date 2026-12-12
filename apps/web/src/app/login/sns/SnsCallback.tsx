"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { t } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { OAUTH_VERIFIER_KEY } from "@/components/SnsLogin";
import { Screen, buttonCls } from "@/components/ui";
import { PageHead } from "@/components/v3ui";
import { safeNext } from "../LoginForm";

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
  const done = useRef(false);

  useEffect(() => {
    if (done.current) return;
    done.current = true;
    const h = new URLSearchParams(window.location.hash.slice(1));
    // 주소창 · 방문 기록에 code 를 남기지 않는다
    window.history.replaceState(null, "", window.location.pathname);
    const next = safeNext(h.get("next"));
    const code = h.get("code");
    const verifier = sessionStorage.getItem(OAUTH_VERIFIER_KEY);
    sessionStorage.removeItem(OAUTH_VERIFIER_KEY);
    const error = h.get("error");
    if (error || !code || !verifier) {
      setErr((ERRORS[error ?? "expired"] ?? ERRORS.failed)());
      return;
    }
    api.auth.oauthExchange({ code, verifier })
      .then((res) => { signIn(res); router.replace(next); })
      .catch(() => setErr(ERRORS.expired()));
  }, [router, signIn]);

  return (
    <Screen className="max-w-md">
      {err ? (
        <>
          <PageHead title={t("로그인")} soft={t("앗,")} strong={t("로그인하지 못했어요")} sub={err} />
          <Link href="/login" className={buttonCls("brandSolid", "large", "sd-press mt-6 w-full")}>{t("다시 로그인하기")}</Link>
        </>
      ) : (
        <p role="status" className="mt-24 text-center text-t5 font-bold">{t("들어가는 중…")}</p>
      )}
    </Screen>
  );
}

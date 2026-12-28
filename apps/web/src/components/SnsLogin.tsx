"use client";

import { useEffect, useState } from "react";
import { t } from "@sotdam/shared";
import { api } from "@/lib/api";
import { API_URL } from "@/lib/config";
import { buttonCls } from "./ui";

/** SNS 간편 로그인 서비스. 화면에 보일 이름과, 로고 대신 쓰는 글자(상표 로고는 쓰지 않는다). */
const PROVIDERS: Record<string, { label: () => string; letter: string }> = {
  kakao: { label: () => t("카카오로 계속하기"), letter: "K" },
  naver: { label: () => t("네이버로 계속하기"), letter: "N" },
  google: { label: () => t("Google로 계속하기"), letter: "G" },
  line: { label: () => t("LINE으로 계속하기"), letter: "L" },
};

export const OAUTH_VERIFIER_KEY = "sotdam.oauthVerifier";

function b64url(bytes: Uint8Array): string {
  let s = "";
  bytes.forEach((b) => { s += String.fromCharCode(b); });
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** 서비스로 보내기: verifier 는 이 탭(sessionStorage)에만 두고, 서버에는 그 해시(challenge)만 보낸다. */
export async function startOAuth(provider: string, next: string, over14 = false) {
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(32)));
  const challenge = b64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))));
  sessionStorage.setItem(OAUTH_VERIFIER_KEY, verifier);
  // over14: 처음 가입하는 SNS 계정이면 서버가 만 14세 이상 확인을 요구한다(이미 있는 계정 로그인에는 쓰지 않음)
  // web: 로그인을 마치면 지금 이 주소로 돌아온다(verifier 가 이 주소의 탭에만 있다). 서버가 허용한 주소일 때만 쓰인다
  const q = new URLSearchParams({ client: "web", web: window.location.origin, challenge, next, over14: String(over14) });
  window.location.assign(`${API_URL}/auth/oauth/${provider}/start?${q}`);
}

/** 로그인 · 가입 화면 아래 'SNS로 계속하기' 버튼들. 서버에 키가 있는 서비스만 보인다. */
export function SnsLogin({ next, over14 = false }: { next: string; over14?: boolean }) {
  const [list, setList] = useState<string[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    api.auth.oauthProviders().then(setList).catch(() => setList([]));
  }, []);
  // 서비스 화면에서 '뒤로'로 돌아오면 브라우저가 멈춰 둔 화면을 그대로 되살린다 → 버튼이 '이동하는 중…'에 잠기지 않게 푼다
  useEffect(() => {
    const on = (e: PageTransitionEvent) => { if (e.persisted) setBusy(null); };
    window.addEventListener("pageshow", on);
    return () => window.removeEventListener("pageshow", on);
  }, []);
  if (!list || list.length === 0) return null;
  return (
    <section aria-label={t("간편 로그인")} className="mt-8">
      <div className="flex items-center gap-3 text-t3 text-sd-fg-muted">
        <span className="h-px flex-1 bg-sd-stroke" />
        {t("간편 로그인")}
        <span className="h-px flex-1 bg-sd-stroke" />
      </div>
      <div className="mt-4 space-y-2.5">
        {list.filter((p) => PROVIDERS[p]).map((p) => (
          <button
            key={p}
            type="button"
            disabled={busy !== null}
            onClick={() => { setBusy(p); setFailed(false); startOAuth(p, next, over14).catch(() => { setBusy(null); setFailed(true); }); }}
            className={buttonCls("neutralOutline", "large", "sd-press w-full gap-3")}
          >
            <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-full border border-sd-stroke bg-sd-neutral-weak text-[15px] font-extrabold text-sd-fg">
              {PROVIDERS[p].letter}
            </span>
            {busy === p ? t("이동하는 중…") : PROVIDERS[p].label()}
          </button>
        ))}
      </div>
      {failed && <p role="alert" className="mt-3 text-center text-[15px] font-semibold">{t("SNS 로그인에 실패했어요. 잠시 뒤 다시 시도해 주세요.")}</p>}
    </section>
  );
}

"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, Field, Notice } from "@/components/ui";
import { errorMessage, WEB_URL } from "@/lib/api";
import { hasAny, homeFor, MASTER_ROLES, STUDIO_ROLES, useAuth } from "@/lib/auth";

const SEED = [
  { email: "creator@sotdam.dev", label: "크리에이터" },
  { email: "business@sotdam.dev", label: "사업자" },
  { email: "master@sotdam.dev", label: "슈퍼 마스터" },
];

export default function LoginPage() {
  const { ready, user, login, logout } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const consoleUser = hasAny(user, [...MASTER_ROLES, ...STUDIO_ROLES]);
  useEffect(() => { if (ready && user && consoleUser) router.replace(homeFor(user)); }, [ready, user, consoleUser, router]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(undefined);
    if (!email.trim() || !password) { setError("이메일과 비밀번호를 입력해 주세요."); return; }
    setBusy(true);
    try {
      await login(email.trim(), password);
      // 이동은 위 effect가 맡는다(일반 회원은 안내를 보여 준다).
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const plainUser = ready && user && !consoleUser;

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <div className="hidden flex-col justify-between bg-olive p-12 text-white lg:flex">
        <div>
          <p className="font-serif text-[34px] font-bold">솥담</p>
          <p className="mt-1 text-white/70">콘솔</p>
        </div>
        <div className="max-w-md">
          <p className="font-serif text-[28px] font-bold leading-snug">레시피로 사람을 부엌에 세우고,<br />그 시간만큼 정당하게 벌어요.</p>
          <ul className="mt-6 space-y-2 text-[14px] text-white/80">
            <li>· 구독료는 내 레시피를 실제로 쓴 구독자 몫에서만 나눠요</li>
            <li>· 매달 마감, 15일 지급, 정산 내역은 줄마다 근거가 있어요</li>
            <li>· 광고는 요리 모드에 절대 나오지 않아요</li>
          </ul>
        </div>
        <p className="text-[12px] text-white/50">크리에이터 · 사업자 스튜디오 / 슈퍼 마스터</p>
      </div>

      <div className="flex items-center justify-center px-5 py-12">
        <div className="w-full max-w-sm">
          <p className="font-serif text-[28px] font-bold lg:hidden">솥담 콘솔</p>
          <h1 className="mt-2 text-[24px] font-extrabold tracking-[-0.03em] lg:mt-0">로그인</h1>
          <p className="mt-1 text-[14px] text-muted">크리에이터·사업자·운영자 계정으로 들어와요.</p>

          {plainUser ? (
            <div className="mt-6 space-y-4">
              <Notice tone="info" title={`${user.displayName}님은 일반 회원이에요`}>
                콘솔은 크리에이터·사업자·운영자 전용이에요. 레시피를 보고 요리하려면 솥담 웹으로 가 주세요.
              </Notice>
              <div className="flex gap-2">
                <a href={WEB_URL} className="inline-flex flex-1 items-center justify-center rounded-full bg-saffron px-4 py-2.5 font-semibold text-ink hover:bg-saffron-deep">솥담 웹으로 가기</a>
                <Button variant="outline" onClick={logout}>다른 계정</Button>
              </div>
            </div>
          ) : (
            <form className="mt-6 space-y-4" onSubmit={onSubmit} noValidate>
              <Field label="이메일" htmlFor="email">
                <input id="email" className="input" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
              </Field>
              <Field label="비밀번호" htmlFor="password">
                <input id="password" className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
              </Field>
              {error && <Notice tone="danger">{error}</Notice>}
              <Button type="submit" variant="primary" size="lg" className="w-full" busy={busy}>로그인</Button>
              {process.env.NODE_ENV !== "production" && (
                <div className="rounded-[14px] border border-line bg-stone p-3 text-[12px] text-muted">
                  <p className="font-semibold text-ink">개발용 시드 계정 (비밀번호 sotdam1234!)</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {SEED.map((s) => (
                      <button key={s.email} type="button" className="rounded-full border border-line bg-white px-2.5 py-1 hover:bg-paper"
                        onClick={() => { setEmail(s.email); setPassword("sotdam1234!"); }}>
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

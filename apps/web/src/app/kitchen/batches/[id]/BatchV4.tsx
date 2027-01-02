"use client";

import Link from "next/link";
import { useState } from "react";
import type { BrewRecipe, DeviceToken, FermentBatch } from "@sotdam/shared";
import { localized, t } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/hooks";
import { dateTimeText } from "@/lib/format";
import { ALCOHOL_BATCH_KINDS } from "@/lib/labels";
import { Field, PrimaryButton, SecondaryButton, inputCls } from "@/components/ui";
import { ConfirmCard, ResultCard } from "@/components/Cards";
import { Sheet } from "@/components/Sheet";
import { ErrorState, Skeleton } from "@/components/states";
import { ActionError, EstimateTag, useAction } from "@/components/v3ui";

const checkLabel = localized({ IN: "범위 안", LOW: "낮음", HIGH: "높음" } as const);
const range = (r: [number, number], digits = 3) => `${r[0].toFixed(digits)}–${r[1].toFixed(digits)}`;

/** 스타일 고르기 + 범위 비교(솥담 자체 기준) */
export function StyleCard({ b, onChange }: { b: FermentBatch; onChange: (b: FermentBatch) => void }) {
  const q = useAsync(() => api.styles.list(b.kind), [b.kind]);
  const act = useAction();
  const styles = q.data ?? [];
  const cur = styles.find((s) => s.code === b.style);
  async function pick(code: string) {
    const res = await act.run(() => api.batches.setStyle(b.id, code || null));
    if (res) onChange(res);
  }
  if (q.loading) return <Skeleton className="mt-5 h-28" />;
  if (q.error) return <div className="mt-5"><ErrorState compact error={q.error} onRetry={q.reload} /></div>;
  if (!styles.length) return null;
  const checks = b.styleCheck ?? {};
  return (
    <section aria-label={t("스타일")} className="mt-5 card p-[18px]">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <label className="block flex-1">
          <span className="mb-1.5 block text-[15px] font-bold">{t("스타일")} <span className="text-[13px] font-semibold text-muted">{t("솥담 자체 기준")}</span></span>
          <select value={b.style ?? ""} onChange={(e) => pick(e.target.value)} disabled={act.busy} className={`${inputCls} h-12`}>
            <option value="">{t("고르지 않음")}</option>
            {styles.map((s) => <option key={s.code} value={s.code}>{t(s.name)}</option>)}
          </select>
        </label>
        <Link href="/tools#styles" className="inline-flex min-h-12 items-center text-[14px] font-semibold text-muted underline">{t("스타일표 보기")}</Link>
      </div>
      {cur && (
        <>
          <p className="mt-2 text-[14px] text-muted">{t(cur.description)}</p>
          {cur.og[1] > 0 && <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
            {([["og", t("처음 비중"), range(cur.og)], ["fg", t("마지막 비중"), range(cur.fg)], ["abv", t("도수"), `${cur.abv[0]}–${cur.abv[1]}%`]] as const).map(([k, label, r]) => {
              const c = checks[k];
              return (
                <div key={k} className="rounded-[14px] bg-stone p-2">
                  <dt className="text-[13px] text-muted">{label}</dt>
                  <dd className="text-[13px] font-semibold">{r}</dd>
                  <dd className="mt-1">
                    {c ? <span className={`inline-flex rounded-[7px] px-2 text-[13px] font-bold leading-5 ${c === "IN" ? "bg-sage text-on-sage" : "border border-line bg-white"}`}>{checkLabel[c]}</span>
                      : <span className="text-[13px] text-muted">{t("기록 전")}</span>}
                  </dd>
                </div>
              );
            })}
          </dl>}
          {checks.abv && <p className="mt-2 flex items-center gap-1 text-[13px] text-muted">{t("도수 비교는 비중으로 셈한 값이에요")} <EstimateTag /></p>}
        </>
      )}
      <ActionError className="mt-2" error={act.error} />
    </section>
  );
}

/** 측정 기기 연결: 배치별 토큰 1개. 토큰은 만든 순간 한 번만 보여 준다. */
export function DeviceCard({ b, onChange }: { b: FermentBatch; onChange: (b: FermentBatch) => void }) {
  const q = useAsync(() => api.batches.getDeviceToken(b.id), [b.id]);
  const act = useAction();
  const [fresh, setFresh] = useState<DeviceToken | null>(null);
  const [confirm, setConfirm] = useState<"revoke" | "rotate" | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const tok = fresh ?? q.data ?? null;

  async function create() {
    const r = await act.run(() => api.batches.deviceToken(b.id));
    if (r) { setFresh(r); setConfirm(null); onChange({ ...b, deviceConnected: true }); }
  }
  async function revoke() {
    const r = await act.run(async () => { await api.batches.revokeDeviceToken(b.id); return true; });
    setConfirm(null);
    if (r) { setFresh(null); q.reload(); onChange({ ...b, deviceConnected: false }); }
  }
  async function copy(label: string, text: string) {
    try { await navigator.clipboard.writeText(text); setCopied(label); setTimeout(() => setCopied(null), 2000); } catch { setCopied(null); }
  }

  return (
    <section className="card p-[18px]">
      <h2 className="font-extrabold">{t("측정 기기 연결")}</h2>
      <p className="mt-1 text-[14px] text-muted">{t("비중계·온도계 같은 기기가 이 주소로 측정값을 보내면 기록에 자동으로 쌓여요(1분에 1번까지).")}</p>
      {q.loading ? <Skeleton className="mt-3 h-20" />
        : q.error ? <div className="mt-3"><ErrorState compact error={q.error} onRetry={q.reload} /></div>
        : !tok ? (
          <div className="mt-3"><SecondaryButton onClick={create} disabled={act.busy || b.status !== "ACTIVE"} className="w-full">{act.busy ? t("만드는 중…") : t("기기 연결 토큰 만들기")}</SecondaryButton></div>
        ) : (
          <div className="mt-3 space-y-3">
            <div>
              <p className="text-[13px] font-bold text-muted">{t("보낼 주소")}</p>
              <div className="mt-1 flex items-center gap-2">
                <code className="min-w-0 flex-1 break-all rounded-[10px] bg-stone px-3 py-2 text-[13px]">{tok.endpoint}</code>
                <button type="button" onClick={() => copy(t("주소"), tok.endpoint)} className="min-h-12 shrink-0 rounded-[15px] border border-line bg-white px-3 text-[14px] font-bold">{t("복사")}</button>
              </div>
            </div>
            {fresh ? (
              <div>
                <p className="text-[13px] font-bold text-muted">{t("토큰 — 지금 한 번만 보여요")}</p>
                <div className="mt-1 flex items-center gap-2">
                  <code className="min-w-0 flex-1 break-all rounded-[10px] bg-stone px-3 py-2 text-[13px]">{fresh.token}</code>
                  <button type="button" onClick={() => copy(t("토큰"), fresh.token)} className="min-h-12 shrink-0 rounded-[15px] border border-line bg-white px-3 text-[14px] font-bold">{t("복사")}</button>
                </div>
                <p className="mt-1 text-[13px] text-muted">{t("기기 설정에 넣어 두세요. 잃어버리면 새로 만들면 돼요.")}</p>
              </div>
            ) : <p className="text-[14px]">{t("연결돼 있어요, {date}에 만듦", { date: dateTimeText(tok.createdAt) })}</p>}
            <p className="text-[14px] text-muted">{tok.lastReadingAt ? t("마지막 측정값, {date}", { date: dateTimeText(tok.lastReadingAt) }) : t("아직 받은 측정값이 없어요.")}</p>
            <details className="text-[13px]">
              <summary className="flex min-h-12 cursor-pointer list-none items-center font-semibold underline">{t("보내는 형식 보기")}</summary>
              <pre className="overflow-x-auto rounded-[10px] bg-stone p-3 text-[13px]">{`POST ${tok.endpoint}\n{ "token": "…", "gravity": 1.012, "tempC": 21.5, "ph": 4.1 }`}</pre>
            </details>
            <div className="grid grid-cols-2 gap-2">
              <SecondaryButton onClick={() => setConfirm("rotate")} disabled={act.busy}>{t("새로 만들기")}</SecondaryButton>
              <SecondaryButton onClick={() => setConfirm("revoke")} disabled={act.busy} className="bg-transparent border border-line">{t("연결 끊기")}</SecondaryButton>
            </div>
            {copied && <p role="status" className="text-[14px] font-semibold">{t("{what}를 복사했어요.", { what: copied })}</p>}
          </div>
        )}
      <ActionError className="mt-2" error={act.error} />
      <ConfirmCard open={confirm !== null} accent={false} busy={act.busy}
        title={confirm === "revoke" ? t("기기 연결을 끊을까요?") : t("토큰을 새로 만들까요?")}
        confirmLabel={confirm === "revoke" ? t("연결 끊기") : t("새로 만들기")}
        points={confirm === "revoke"
          ? [t("지금 토큰은 더 쓸 수 없어요."), t("기기가 보내는 값은 기록되지 않아요."), t("지금까지 쌓인 기록은 그대로 있어요.")]
          : [t("지금 토큰은 더 쓸 수 없어요."), t("새 토큰을 한 번만 보여 드려요. 기기 설정을 바꿔 주세요.")]}
        onCancel={() => setConfirm(null)}
        onConfirm={() => (confirm === "revoke" ? revoke() : create())} />
    </section>
  );
}

/** 배치를 레시피로 공유 → 양조 레시피 라이브러리 */
export function ShareCard({ b }: { b: FermentBatch }) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(b.name);
  const [summary, setSummary] = useState("");
  const [volume, setVolume] = useState("");
  const act = useAction();
  const [done, setDone] = useState<BrewRecipe | null>(null);
  const alcohol = ALCOHOL_BATCH_KINDS.includes(b.kind);
  const blocked = alcohol && !user?.adultVerified;

  async function share(e: React.FormEvent) {
    e.preventDefault();
    const v = volume.trim() ? Number(volume) : undefined;
    const r = await act.run(() => api.batches.share(b.id, { name: name.trim(), summary: summary.trim(), volumeL: v && v > 0 ? v : undefined, style: b.style }));
    if (r) setDone(r);
  }
  return (
    <section className="card p-[18px]">
      <h2 className="font-extrabold">{t("레시피로 공유")}</h2>
      <p className="mt-1 text-[14px] text-muted">{t("재료와 일정을 다른 사람이 복사해 쓸 수 있게 공개해요. 내 기록 사진·메모는 공개되지 않아요.")}</p>
      {blocked ? <p className="mt-3 text-[14px] font-semibold">{t("술 레시피는 성인 확인을 한 사람만 공유할 수 있어요.")} <Link href="/me#adult" className="underline">{t("성인 확인하기")}</Link></p>
        : <SecondaryButton onClick={() => setOpen(true)} className="mt-3 w-full">{t("레시피로 공유")}</SecondaryButton>}
      <Sheet open={open} onClose={() => { setOpen(false); setDone(null); }} title={t("레시피로 공유")}>
        {done ? (
          <ResultCard emoji="📚" title={t("공유했어요")} summary={t("'{name}'이 양조 레시피에 올라갔어요.", { name: done.name })}
            actions={<PrimaryButton href={`/brew-recipes/${done.id}`}>{t("공유한 레시피 보기")}</PrimaryButton>} />
        ) : (
          <form onSubmit={share} className="space-y-3">
            <Field label={t("이름")}><input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required className={inputCls} /></Field>
            <Field label={t("한 줄 소개")} hint={t("어떤 맛인지, 무엇이 좋았는지")}><textarea value={summary} onChange={(e) => setSummary(e.target.value)} maxLength={300} rows={3} required className={`${inputCls} h-auto py-3`} /></Field>
            <Field label={t("양(L, 선택)")}><input value={volume} onChange={(e) => setVolume(e.target.value)} inputMode="decimal" className={inputCls} /></Field>
            <p className="text-[13px] text-muted">{alcohol ? t("공개하면 누구나 볼 수 있어요(술 레시피는 성인 확인을 한 사람만). 내 레시피에서 언제든 내릴 수 있어요.") : t("공개하면 누구나 볼 수 있어요. 내 레시피에서 언제든 내릴 수 있어요.")}</p>
            <PrimaryButton type="submit" disabled={act.busy || !name.trim() || !summary.trim()}>{act.busy ? t("올리는 중…") : t("공개하기")}</PrimaryButton>
            <ActionError error={act.error} />
          </form>
        )}
      </Sheet>
    </section>
  );
}

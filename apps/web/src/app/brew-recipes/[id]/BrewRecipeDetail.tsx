"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { BrewRecipe } from "@sotdam/shared";
import { t } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/hooks";
import { errorKind } from "@/lib/errors";
import { dateText } from "@/lib/format";
import { ALCOHOL_BATCH_KINDS, batchKindLabel } from "@/lib/labels";
import { Field, PrimaryButton, Screen, SecondaryButton, SectionTitle, inputCls } from "@/components/ui";
import { SplitView } from "@/components/SplitView";
import { ConfirmCard } from "@/components/Cards";
import { EmptyState, ErrorState, Skeleton } from "@/components/states";
import { HeartIcon } from "@/components/Icons";
import { ActionError, EstimateTag, UserName, useAction } from "@/components/v3ui";
import { TopBar } from "@/components/TopBar";

export function BrewRecipeDetail({ id }: { id: number }) {
  const { user, ready } = useAuth();
  const q = useAsync(() => api.brewRecipes.get(id), [id, user?.id], ready && Number.isFinite(id));
  const r = q.data;
  const blocked = r && ALCOHOL_BATCH_KINDS.includes(r.kind) && !user?.adultVerified;
  return (
    <Screen>
      <TopBar title={t("양조 레시피")} backHref="/brew-recipes" />
      {!ready || q.loading ? <Skeleton className="mt-4 h-96" />
        : q.error ? <div className="mt-4">{errorKind(q.error) === "adult" ? <AdultGate id={id} /> : errorKind(q.error) === "notfound" ? <EmptyState emoji="📚" title={t("레시피를 찾을 수 없어요")} body={t("공유를 내렸을 수 있어요.")} /> : <ErrorState error={q.error} onRetry={q.reload} />}</div>
        : blocked ? <div className="mt-4"><AdultGate id={id} /></div>
        : r ? <Body r={r} /> : null}
    </Screen>
  );
}

function AdultGate({ id }: { id: number }) {
  const { user } = useAuth();
  return <EmptyState emoji="🔞" title={t("성인 확인이 필요한 레시피예요")} body={t("술 레시피는 성인 확인을 한 사람만 볼 수 있어요.")}
    action={<Link href={user ? "/me#adult" : `/login?next=/brew-recipes/${id}`} className="inline-flex min-h-12 items-center rounded-[18px] bg-sage px-6 font-bold text-on-sage">{user ? t("성인 확인하기") : t("로그인하기")}</Link>} />;
}

function Body({ r: initial }: { r: BrewRecipe }) {
  const [r, setR] = useState(initial);
  useEffect(() => setR(initial), [initial]);
  return (
    <div className="mt-2">
      <SplitView paneLabel={t("내 배치로 복사")} pane={<ClonePane r={r} onLike={setR} />}>
        <article>
          <p className="text-[14px] font-semibold text-muted">{batchKindLabel[r.kind]}{r.style ? ` · ${r.style}` : ""} · {dateText(r.createdAt)}</p>
          <h1 className="font-serif text-[28px] font-bold leading-tight">{r.name}</h1>
          <div className="mt-2"><UserName u={r.author} /></div>
          <p className="mt-4 whitespace-pre-line text-[16px] leading-7">{r.summary}</p>
          {!!(r.volumeL || r.og || r.fg || r.abv !== undefined) && (
            <dl className="mt-5 grid grid-cols-2 gap-3 rounded-[18px] glass p-5">
              {!!r.volumeL && <div><dt className="text-[13px] text-muted">{t("양")}</dt><dd className="text-[18px] font-extrabold">{r.volumeL}L</dd></div>}
              {!!r.og && <div><dt className="text-[13px] text-muted">{t("처음 비중")}</dt><dd className="text-[18px] font-extrabold">{r.og.toFixed(3)}</dd></div>}
              {!!r.fg && <div><dt className="text-[13px] text-muted">{t("마지막 비중")}</dt><dd className="text-[18px] font-extrabold">{r.fg.toFixed(3)}</dd></div>}
              {r.abv !== undefined && <div><dt className="flex items-center gap-1 text-[13px] text-muted">{t("도수")} <EstimateTag /></dt><dd className="text-[18px] font-extrabold">{r.abv}%</dd></div>}
            </dl>
          )}
          <SectionTitle>{t("재료")}</SectionTitle>
          {!r.ingredients.length ? <p className="text-muted">{t("적힌 재료가 없어요.")}</p> : (
            <ul className="divide-y divide-line rounded-[18px] glass px-4">
              {r.ingredients.map((i, n) => (
                <li key={n} className="flex min-h-12 items-center justify-between gap-3 py-2 text-[16px]">
                  <span>{i.name}</span><span className="font-semibold">{i.grams ? `${i.grams}g` : i.amount ?? ""}</span>
                </li>
              ))}
            </ul>
          )}
          <SectionTitle>{t("일정")}</SectionTitle>
          {!r.timeline.length ? <p className="text-muted">{t("적힌 일정이 없어요.")}</p> : (
            <ol className="space-y-2">
              {r.timeline.slice().sort((a, b) => a.afterDays - b.afterDays).map((tl, n) => (
                <li key={n} className="flex gap-3 text-[16px]"><span className="w-16 shrink-0 font-bold text-muted">{tl.afterDays === 0 ? t("첫날") : t("{n}일째", { n: tl.afterDays })}</span><span>{tl.text}</span></li>
              ))}
            </ol>
          )}
          {ALCOHOL_BATCH_KINDS.includes(r.kind) && <p className="mt-6 text-[13px] text-muted">{t("판매하려면 주류 제조면허가 필요해요. 집에서 증류는 하지 않아요.")}</p>}
        </article>
      </SplitView>
    </div>
  );
}

function ClonePane({ r, onLike }: { r: BrewRecipe; onLike: (r: BrewRecipe) => void }) {
  const { user } = useAuth();
  const router = useRouter();
  const like = useAction();
  const clone = useAction();
  const [confirm, setConfirm] = useState(false);
  const [name, setName] = useState(r.name);
  const [startedAt, setStartedAt] = useState(() => new Date().toISOString().slice(0, 10));

  async function toggleLike() {
    if (!user) { router.push(`/login?next=/brew-recipes/${r.id}`); return; }
    const next = !r.likedByMe;
    onLike({ ...r, likedByMe: next, likes: r.likes + (next ? 1 : -1) });
    const ok = await like.run(async () => { if (next) await api.brewRecipes.like(r.id); else await api.brewRecipes.unlike(r.id); return true; });
    if (!ok) onLike(r);
  }
  async function doClone() {
    const b = await clone.run(() => api.brewRecipes.clone(r.id, { name: name.trim() || undefined, startedAt: new Date(startedAt).toISOString() }));
    if (b) router.push(`/kitchen/batches/${b.id}`);
  }
  return (
    <section className="space-y-3 rounded-[18px] glass p-5">
      <button type="button" onClick={toggleLike} aria-pressed={r.likedByMe} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-[18px] glass font-bold">
        <HeartIcon filled={r.likedByMe} size={20} /> {r.likedByMe ? t("좋아요 함") : t("좋아요")} · {r.likes}
      </button>
      <ActionError error={like.error} />
      <hr className="border-line" />
      <h2 className="font-extrabold">{t("내 배치로 복사")}</h2>
      <p className="text-[14px] text-muted">{t("재료와 일정이 들어간 새 병을 내 주방에 만들어요. 지금까지 {n}명이 복사했어요.", { n: r.clones })}</p>
      {user ? (
        <>
          <Field label={t("병 이름")}><input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} className={`${inputCls} h-12`} /></Field>
          <Field label={t("시작하는 날")}><input type="date" value={startedAt} onChange={(e) => setStartedAt(e.target.value)} className={`${inputCls} h-12`} /></Field>
          <PrimaryButton onClick={() => setConfirm(true)} disabled={clone.busy}>{t("복사해서 시작하기")}</PrimaryButton>
        </>
      ) : <SecondaryButton href={`/login?next=/brew-recipes/${r.id}`} className="w-full">{t("로그인하고 복사하기")}</SecondaryButton>}
      <ActionError error={clone.error} limitText={t("지금 구독으로 만들 수 있는 병 수를 다 썼어요.")} />
      <ConfirmCard open={confirm} title={t("내 배치로 복사할까요?")} confirmLabel={t("복사하기")} busy={clone.busy}
        points={[t("'{name}' 병이 내 주방에 생겨요.", { name: name.trim() || r.name }), t("일정은 {date}부터 계산해요.", { date: startedAt }), t("만든 사람에게 복사했다는 알림이 가요.")]}
        onCancel={() => setConfirm(false)} onConfirm={() => { setConfirm(false); void doClone(); }} />
    </section>
  );
}

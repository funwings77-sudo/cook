"use client";

import { useState } from "react";
import type { TastingInput, TastingKind, TastingNote, TastingStats } from "@sotdam/shared";
import { t } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync, type AsyncState } from "@/lib/hooks";
import { dateText } from "@/lib/format";
import { uploadFile } from "@/lib/upload";
import { ALCOHOL_TASTING_KINDS, TASTING_KINDS, tastingKindLabel, tastingScoreLabel } from "@/lib/labels";
import { Field, PrimaryButton, Screen, SecondaryButton, inputCls } from "@/components/ui";
import { SplitView } from "@/components/SplitView";
import { Sheet } from "@/components/Sheet";
import { ConfirmCard } from "@/components/Cards";
import { EmptyState, ErrorState, LoginPrompt, Skeleton } from "@/components/states";
import { ActionError, FilePick, PageHead, StarInput, useAction, useToast } from "@/components/v3ui";
import { ScoreSlider } from "@/components/v4ui";
import { Glyph, StarRow } from "@/components/Icons";

type Scores = TastingNote["scores"];
const SCORE_KEYS = Object.keys(tastingScoreLabel) as (keyof Scores)[];

export function TastingsClient() {
  const { user, ready } = useAuth();
  const adult = !!user?.adultVerified;
  const kinds = TASTING_KINDS.filter((k) => adult || !ALCOHOL_TASTING_KINDS.includes(k));
  const [kind, setKind] = useState<TastingKind | "">("");
  const [page, setPage] = useState(0);
  const [tick, setTick] = useState(0);
  const list = useAsync(() => api.tastings.list({ kind: kind || undefined, page }), [kind, page, tick, user?.id], ready && !!user);
  const stats = useAsync(() => api.tastings.stats(), [tick, user?.id], ready && !!user);
  const [edit, setEdit] = useState<TastingNote | "new" | null>(null);
  const toast = useToast();
  const items = (list.data?.items ?? []).filter((n) => adult || !ALCOHOL_TASTING_KINDS.includes(n.kind));
  const reload = (msg: string) => { setEdit(null); setTick((x) => x + 1); toast.show(msg); };

  return (
    <Screen>
      <PageHead title={t("시음 기록")} back="/kitchen" soft={t("마셔 보고 먹어 본")} strong={t("맛을 기록해요")} sub={t("마셔 본 술·음료, 먹어 본 발효 음식을 나만 보는 기록장에 적어요.")}
        action={user ? <SecondaryButton onClick={() => setEdit("new")}>{t("+ 기록하기")}</SecondaryButton> : undefined} />
      <div className="mt-5">
        {!ready ? <Skeleton className="h-40" />
          : !user ? <LoginPrompt what={t("시음 기록을 남길 수 있어요")} next="/kitchen/tastings" />
          : (
            <SplitView paneLabel={t("기록 통계")} pane={<StatsPane s={stats} adult={adult} />}>
              <label className="block max-w-xs">
                <span className="sr-only">{t("종류")}</span>
                <select value={kind} onChange={(e) => { setKind(e.target.value as TastingKind | ""); setPage(0); }} className={`${inputCls} h-12`}>
                  <option value="">{t("모든 종류")}</option>
                  {kinds.map((k) => <option key={k} value={k}>{tastingKindLabel[k]}</option>)}
                </select>
              </label>
              <div className="mt-4">
                {list.loading ? <div className="space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-20" />)}</div>
                  : list.error ? <ErrorState error={list.error} onRetry={() => setTick((x) => x + 1)} />
                  : !items.length ? <EmptyState emoji="🍶" title={t("아직 기록이 없어요")} body={t("맛을 점수로 남겨 두면 내 취향을 알 수 있어요.")} action={<div className="w-64"><PrimaryButton onClick={() => setEdit("new")}>{t("첫 기록 남기기")}</PrimaryButton></div>} />
                  : (
                    <>
                      <ul className="divide-y divide-line card">
                        {items.map((n) => (
                          <li key={n.id}>
                            <button type="button" onClick={() => setEdit(n)} className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left">
                              {n.photoUrl
                                // eslint-disable-next-line @next/next/no-img-element
                                ? <img src={n.photoUrl} alt="" className="h-14 w-14 shrink-0 rounded-[12px] object-cover" />
                                : <span aria-hidden className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[12px] bg-stone"><Glyph e="🍶" size={22} /></span>}
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-[16px] font-bold">{n.name}</span>
                                <span className="block text-[13px] text-muted">{tastingKindLabel[n.kind]}{n.maker ? `, ${n.maker}` : ""}{n.abv !== undefined && adult ? `, ${n.abv}%` : ""}, {dateText(n.tastedAt)}</span>
                              </span>
                              <span className="shrink-0 text-star" aria-label={t("별점 {n}점", { n: n.rating })}><StarRow n={n.rating} /></span>
                            </button>
                          </li>
                        ))}
                      </ul>
                      {list.data && (page > 0 || (page + 1) * list.data.size < list.data.total) && (
                        <div className="mt-4 flex justify-center gap-2">
                          <SecondaryButton disabled={page === 0} onClick={() => setPage((p) => p - 1)}>{t("이전")}</SecondaryButton>
                          <SecondaryButton disabled={(page + 1) * list.data.size >= list.data.total} onClick={() => setPage((p) => p + 1)}>{t("다음")}</SecondaryButton>
                        </div>
                      )}
                    </>
                  )}
              </div>
              <p className="mt-6 text-[13px] text-muted">{t("기록과 사진은 나만 볼 수 있어요. 술 기록은 성인 확인을 한 사람만 남길 수 있어요.")}</p>
            </SplitView>
          )}
      </div>
      <Sheet open={edit !== null} onClose={() => setEdit(null)} title={edit && edit !== "new" ? t("기록 고치기") : t("시음 기록")}>
        {edit !== null && <TastingForm key={edit === "new" ? "new" : edit.id} base={edit === "new" ? null : edit} kinds={kinds} adult={adult} onSaved={reload} />}
      </Sheet>
      {toast.node}
    </Screen>
  );
}

function StatsPane({ s, adult }: { s: AsyncState<TastingStats>; adult: boolean }) {
  if (s.loading) return <Skeleton className="h-64" />;
  if (s.error) return <ErrorState compact error={s.error} onRetry={s.reload} />;
  const d = s.data;
  if (!d || d.total === 0) return <section className="card p-[18px] text-[15px] text-muted">{t("기록이 쌓이면 종류별 평균 별점과 맛 점수를 보여 드려요.")}</section>;
  const byKind = d.byKind.filter((k) => adult || !ALCOHOL_TASTING_KINDS.includes(k.kind));
  return (
    <section className="space-y-4 card p-[18px]">
      <h2 className="font-extrabold">{t("내 기록 {n}개", { n: d.total })}</h2>
      <div>
        <p className="mb-2 text-[13px] font-bold text-muted">{t("평균 맛 점수")}</p>
        <ul className="space-y-1.5">
          {SCORE_KEYS.map((k) => (
            <li key={k} className="flex items-center gap-2 text-[14px]">
              <span className="w-14 shrink-0">{tastingScoreLabel[k]}</span>
              <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-stone" aria-hidden><span className="block h-full rounded-full bg-sage" style={{ width: `${(d.avgScores[k] / 5) * 100}%` }} /></span>
              <span className="w-8 text-right font-semibold">{d.avgScores[k].toFixed(1)}</span>
            </li>
          ))}
        </ul>
      </div>
      {byKind.length > 0 && (
        <div>
          <p className="mb-2 text-[13px] font-bold text-muted">{t("종류별")}</p>
          <ul className="space-y-1 text-[14px]">
            {byKind.map((k) => <li key={k.kind} className="flex justify-between"><span>{tastingKindLabel[k.kind]} {t("{n}개", { n: k.count })}</span><span className="font-semibold"><Glyph e="★" size={17} className="mr-1.5" />{k.avgRating.toFixed(1)}</span></li>)}
          </ul>
        </div>
      )}
      {d.topRated.length > 0 && (
        <div>
          <p className="mb-2 text-[13px] font-bold text-muted">{t("가장 좋았던 것")}</p>
          <ul className="space-y-1 text-[14px]">{d.topRated.filter((n) => adult || !ALCOHOL_TASTING_KINDS.includes(n.kind)).slice(0, 3).map((n) => <li key={n.id}><Glyph e="★" size={17} className="mr-1.5" />{n.rating}, {n.name}</li>)}</ul>
        </div>
      )}
    </section>
  );
}

const today = () => new Date().toISOString().slice(0, 10);

function TastingForm({ base, kinds, adult, onSaved }: { base: TastingNote | null; kinds: TastingKind[]; adult: boolean; onSaved: (msg: string) => void }) {
  const [name, setName] = useState(base?.name ?? "");
  const [kind, setKind] = useState<TastingKind>(base?.kind ?? kinds[0] ?? "OTHER");
  const [maker, setMaker] = useState(base?.maker ?? "");
  const [abv, setAbv] = useState(base?.abv !== undefined ? String(base.abv) : "");
  const [rating, setRating] = useState(base?.rating ?? 0);
  const [scores, setScores] = useState<Scores>(base?.scores ?? { sweet: 0, sour: 0, body: 0, fizz: 0, aroma: 0 });
  const [notes, setNotes] = useState(base?.notes ?? "");
  const [tastedAt, setTastedAt] = useState(base?.tastedAt?.slice(0, 10) ?? today());
  const [photo, setPhoto] = useState<{ id: string; url: string } | null>(null);
  const [del, setDel] = useState(false);
  const up = useAction();
  const act = useAction();
  const alcohol = ALCOHOL_TASTING_KINDS.includes(kind);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) { act.setError(new Error(t("이름을 적어 주세요."))); return; }
    if (rating < 1) { act.setError(new Error(t("별점을 골라 주세요."))); return; }
    const a = abv.trim() ? Number(abv) : undefined;
    if (a !== undefined && (!Number.isFinite(a) || a < 0 || a > 25)) { act.setError(new Error(t("도수는 0~25 사이로 적어 주세요."))); return; }
    const body: TastingInput = {
      name: name.trim(), kind, maker: maker.trim() || undefined, abv: alcohol && adult ? a : undefined, rating, scores,
      notes: notes.trim() || undefined, batchId: base?.batchId, tastedAt: new Date(tastedAt).toISOString(), photoUploadId: photo?.id,
    };
    const r = await act.run(() => (base ? api.tastings.update(base.id, body) : api.tastings.create(body)));
    if (r) onSaved(base ? t("고쳤어요") : t("기록했어요"));
  }
  async function remove() {
    if (!base) return;
    const r = await act.run(async () => { await api.tastings.remove(base.id); return true; });
    setDel(false);
    if (r) onSaved(t("지웠어요"));
  }
  return (
    <form onSubmit={save} className="space-y-4">
      <Field label={t("이름")}><input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder={t("무엇을 맛봤나요?")} className={inputCls} /></Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label={t("종류")}>
          <select value={kind} onChange={(e) => setKind(e.target.value as TastingKind)} className={inputCls}>
            {kinds.map((k) => <option key={k} value={k}>{tastingKindLabel[k]}</option>)}
          </select>
        </Field>
        <Field label={t("맛본 날")}><input type="date" value={tastedAt} max={today()} onChange={(e) => setTastedAt(e.target.value)} className={inputCls} /></Field>
      </div>
      <Field label={t("만든 곳(선택)")} hint={t("직접 적는 글이에요")}><input value={maker} onChange={(e) => setMaker(e.target.value)} maxLength={60} className={inputCls} /></Field>
      {alcohol && adult && <Field label={t("도수 %(선택)")}><input value={abv} onChange={(e) => setAbv(e.target.value)} inputMode="decimal" className={inputCls} /></Field>}
      <div><span className="mb-1 block text-[15px] font-bold">{t("별점")}</span><StarInput value={rating} onChange={setRating} /></div>
      <fieldset className="space-y-1 card p-4">
        <legend className="px-1 text-[15px] font-bold">{t("맛 점수(0~5)")}</legend>
        {SCORE_KEYS.map((k) => <ScoreSlider key={k} label={tastingScoreLabel[k]} value={scores[k]} onChange={(n) => setScores((s) => ({ ...s, [k]: n }))} />)}
      </fieldset>
      <Field label={t("메모(선택)")}><textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} rows={3} className={`${inputCls} h-auto py-3`} /></Field>
      <div className="flex flex-wrap items-center gap-3">
        <FilePick accept="image/jpeg,image/png,image/webp,image/heic" label={up.busy ? t("올리는 중…") : photo || base?.photoUrl ? t("사진 바꾸기") : t("사진(선택)")} disabled={up.busy}
          onPick={async ([f]) => { const u = await up.run(() => uploadFile(f, "TASTING")); if (u) setPhoto({ id: u.id, url: u.url }); }} />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {(photo?.url || base?.photoUrl) && <img src={photo?.url ?? base?.photoUrl} alt={t("기록 사진")} className="h-14 w-14 rounded-[10px] object-cover" />}
        <span className="text-[13px] text-muted">{t("사진은 나만 봐요")}</span>
      </div>
      <ActionError error={up.error} />
      <PrimaryButton type="submit" disabled={act.busy || up.busy}>{act.busy ? t("저장하는 중…") : t("저장")}</PrimaryButton>
      {base && <button type="button" onClick={() => setDel(true)} className="min-h-12 w-full rounded-[20px] font-bold text-muted">{t("이 기록 지우기")}</button>}
      <ActionError error={act.error} />
      <ConfirmCard open={del} title={t("이 기록을 지울까요?")} confirmLabel={t("지우기")} accent={false} busy={act.busy}
        points={[t("'{name}' 기록과 사진이 없어져요.", { name: base?.name }), t("되돌릴 수 없어요.")]} onCancel={() => setDel(false)} onConfirm={remove} />
    </form>
  );
}

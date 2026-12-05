"use client";

import { useEffect, useRef, useState } from "react";
import type { AiPantryRecipeResult, BatchKind, FermentBatch, PantryEntry } from "@sotdam/shared";
import { ZONES, guessZone, loadPantryEntries, savePantryEntries, zoneEmoji, zoneLabel } from "@/lib/pantry";
import { multiStageBrew, won } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { errorKind, errorMessage } from "@/lib/errors";
import { useAsync } from "@/lib/hooks";
import { dateText } from "@/lib/format";
import { ResultCard } from "@/components/Cards";
import { Cover } from "@/components/Cover";
import Link from "next/link";
import { Field, Headline, PrimaryButton, Screen, SecondaryButton, SectionTitle, TopBar, inputCls } from "@/components/ui";
import { CardGridSkeleton, EmptyState, ErrorState, LoginPrompt, Skeleton } from "@/components/states";
import { FeedGrid } from "@/components/FeedGrid";
import { PaywallSheet } from "@/components/PaywallSheet";
import { CheckIcon, XIcon } from "@/components/Icons";
import { PANTRY_ITEMS } from "./ingredients";
import { ActionError, EstimateTag, useAction } from "@/components/v3ui";
import { BATCH_KINDS, GRAVITY_KINDS, batchKindLabel } from "@/lib/labels";

export function KitchenClient() {
  const { user, ready } = useAuth();
  return (
    <Screen>
      <TopBar back={false} title="내 주방" />
      <Headline className="mt-2" soft="오늘 주방에는" strong="무엇이 있나요?" />
      <p className="mt-2 text-[15px] text-muted">가진 재료, 저장한 레시피, 만든 요리, 장볼 목록, 발효 중인 병을 한곳에서 봐요.</p>
      {!ready ? <Skeleton className="mt-6 h-64" /> : !user ? (
        <>
          <div className="mt-6"><PrimaryButton href="/kitchen/cook-now">가진 재료로 지금 만들 수 있는 요리 보기</PrimaryButton></div>
          <p className="mt-2 text-[13px] text-muted">로그인하지 않아도 재료를 적어서 바로 볼 수 있어요.</p>
          <div className="mt-6"><LoginPrompt what="가진 재료와 저장한 레시피를 볼 수 있어요" next="/kitchen" /></div>
          <QuickLinks />
        </>
      ) : (
        <>
          <QuickLinks />
          <Pantry />
          <ShoppingSummary />
          <Batches />
          <Saved />
          <Cooks />
        </>
      )}
    </Screen>
  );
}

// ───────── 가진 재료 ─────────
function Pantry() {
  const { user } = useAuth();
  // v5: 두는 곳까지 담은 냉장고(entries). 아직 안 되면 예전 이름 목록(pantry.get/set)으로 대신한다.
  const q = useAsync(() => loadPantryEntries(), [user?.id]);
  const [entries, setEntries] = useState<PantryEntry[] | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [suggest, setSuggest] = useState<AiPantryRecipeResult | null>(null);
  const [maxMinutes, setMaxMinutes] = useState<number | null>(null);
  const ai = useAction();
  const usage = useAsync(() => api.ai.usage(), [user?.id]);
  const [missingMsg, setMissingMsg] = useState<string | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => { if (q.data) setEntries(q.data.entries); }, [q.data]);
  const items = entries;
  const list = (entries ?? []).map((e) => e.name);

  function toggle(name: string) {
    const cur = entries ?? [];
    const next = cur.some((e) => e.name === name) ? cur.filter((e) => e.name !== name) : [...cur, { name, zone: guessZone(name) }];
    setEntries(next);
    setStatus("저장하는 중…");
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(async () => {
      try { setEntries(await savePantryEntries(next)); setStatus("저장했어요"); }
      catch (e) { setStatus(errorMessage(e)); }
    }, 600);
  }

  async function ask() {
    setSuggest(null); setMissingMsg(null);
    const res = await ai.run(() => api.ai.pantryRecipe({ ingredients: list, maxMinutes: maxMinutes ?? undefined }));
    if (res) { setSuggest(res); usage.reload(); }
  }
  async function addMissing(names: string[]) {
    const r = await ai.run(async () => { for (const n of names) await api.shopping.add({ name: n }); return true; });
    if (r) setMissingMsg(`장보기에 ${names.length}개 담았어요.`);
  }

  const extras = list.filter((x) => !PANTRY_ITEMS.some((p) => p.name === x));

  return (
    <section aria-labelledby="pantry-title">
      <SectionTitle action={status ? <span role="status" className="text-[13px] text-muted">{status}</span> : undefined}>
        <span id="pantry-title">가진 재료</span>
      </SectionTitle>
      {q.loading && !items ? <Skeleton className="h-72" /> : q.error && !items ? <ErrorState error={q.error} onRetry={q.reload} /> : (
        <>
          <ZoneSummary entries={entries ?? []} />
          <div className="mt-3"><PrimaryButton href="/kitchen/cook-now">지금 만들 수 있는 요리 보기</PrimaryButton></div>
          <p className="mb-3 mt-5 text-[15px] text-muted">자주 쓰는 재료는 눌러서 바로 넣고 빼요. {list.length}개 있어요.</p>
          <div className="grid grid-cols-4 gap-2">
            {PANTRY_ITEMS.map((p) => {
              const on = list.includes(p.name);
              return (
                <button key={p.name} type="button" onClick={() => toggle(p.name)} aria-pressed={on}
                  className={`relative flex aspect-square flex-col items-center justify-center gap-1 rounded-[22px] text-[14px] font-semibold ${on ? "bg-olive text-white" : "bg-stone"}`}>
                  <span aria-hidden className="text-[28px] leading-none">{p.emoji}</span>
                  {p.name}
                  {on && <span className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-white text-olive"><CheckIcon size={13} strokeWidth={3} /></span>}
                </button>
              );
            })}
          </div>
          {extras.length > 0 && <p className="mt-3 text-[14px] text-muted">그 밖에: {extras.join(", ")}</p>}
          <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="시간">
            {[null, 15, 30, 60].map((m) => <button key={String(m)} type="button" aria-pressed={maxMinutes === m} onClick={() => setMaxMinutes(m)}
              className={`min-h-12 rounded-full px-4 text-[15px] font-semibold ${maxMinutes === m ? "bg-inverse text-inverse-fg" : "bg-stone"}`}>{m ? `${m}분 안에` : "시간 상관없이"}</button>)}
          </div>
          <div className="mt-3">
            <PrimaryButton onClick={ask} disabled={ai.busy || list.length === 0}>{ai.busy ? "찾는 중…" : "있는 재료로 뭐 만들지 보여 줘"}</PrimaryButton>
          </div>
          {usage.data && <p className="mt-2 text-[13px] text-muted">오늘 AI 재료 추천 {usage.data.pantryRecipe.used}/{usage.data.pantryRecipe.limit}번 · 발효 도우미 {usage.data.fermentHelp.used}/{usage.data.fermentHelp.limit}번 썼어요</p>}
          <ActionError className="mt-3" error={ai.error} limitText="오늘 쓸 수 있는 횟수를 다 썼어요. 내일 다시 쓰거나 구독하면 더 많이 쓸 수 있어요." />
          {suggest && (
            <ResultCard className="mt-5" emoji="✨"
              title={suggest.matches.length ? `가진 재료로 ${suggest.matches.length}개를 만들 수 있어요` : suggest.idea ? "이렇게 만들어 보면 어때요?" : "딱 맞는 레시피가 없어요"}
              summary={`${suggest.engine === "AI" ? "AI 추천" : "규칙 추천"} · 오늘 ${Math.max(0, suggest.remaining)}번 더 쓸 수 있어요`}
              actions={<SecondaryButton onClick={() => setSuggest(null)} className="w-full">닫기</SecondaryButton>}>
              {suggest.matches.length > 0 && <FeedGrid items={suggest.matches} />}
              {suggest.idea && (
                <div className={`${suggest.matches.length ? "mt-5 border-t border-line pt-5" : ""}`}>
                  <p className="text-[13px] font-bold text-muted">새 아이디어 {suggest.engine === "AI" ? "(AI)" : "(규칙)"}</p>
                  <h3 className="font-serif text-[20px] font-bold">{suggest.idea.title}</h3>
                  {suggest.idea.summary && <p className="text-[15px] text-muted">{suggest.idea.summary}</p>}
                  {suggest.idea.ingredients.length > 0 && <p className="mt-2 text-[15px]"><b>재료</b> · {suggest.idea.ingredients.map((x) => `${x.name} ${x.household}`.trim()).join(", ")}</p>}
                  {suggest.idea.steps.length > 0 && (
                    <ol className="mt-2 list-decimal space-y-1 pl-5 text-[15px]">{suggest.idea.steps.map((st) => <li key={st.order}>{st.text}</li>)}</ol>
                  )}
                  {suggest.idea.missing.length > 0 && (
                    <div className="mt-3 rounded-[14px] bg-stone p-3">
                      <p className="text-[15px]"><b>없는 재료</b> · {suggest.idea.missing.join(", ")}</p>
                      <button type="button" onClick={() => addMissing(suggest.idea!.missing)} disabled={ai.busy} className="mt-1 min-h-12 font-bold underline">장보기에 담기</button>
                      {missingMsg && <p role="status" className="text-[14px]">{missingMsg}</p>}
                    </div>
                  )}
                  <p className="mt-2 text-[12px] text-muted">아이디어는 검수되지 않은 제안이에요. 불·칼을 쓸 때는 조심해요.</p>
                </div>
              )}
            </ResultCard>
          )}
        </>
      )}
    </section>
  );
}
/** 두는 곳별 개수 — 누르면 그 칸이 열린 '지금 만들 수 있는 요리'로 간다 */
function ZoneSummary({ entries }: { entries: PantryEntry[] }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {ZONES.map((z) => {
        const xs = entries.filter((e) => e.zone === z);
        return (
          <Link key={z} href={`/kitchen/cook-now?zone=${z}`} className="glass flex min-h-20 flex-col justify-center rounded-[22px] p-4 shadow-soft">
            <span className="flex items-center gap-2 text-[15px] font-bold"><span aria-hidden>{zoneEmoji[z]}</span>{zoneLabel[z]} <span className="text-muted">{xs.length}</span></span>
            <span className="mt-0.5 truncate text-[13px] text-muted">{xs.length ? xs.slice(0, 4).map((e) => e.name).join(", ") + (xs.length > 4 ? " 등" : "") : "비어 있어요 · 눌러서 적기"}</span>
          </Link>
        );
      })}
    </div>
  );
}

// ───────── 저장한 레시피 ─────────
function Saved() {
  const { user } = useAuth();
  const q = useAsync(() => api.recipes.saved(), [user?.id]);
  return (
    <section aria-labelledby="saved-title">
      <SectionTitle><span id="saved-title">저장한 레시피</span></SectionTitle>
      {q.loading ? <CardGridSkeleton count={3} /> : q.error ? <ErrorState error={q.error} onRetry={q.reload} compact />
        : !q.data?.length ? <EmptyState emoji="🤍" title="아직 저장한 레시피가 없어요" body="레시피 사진 위 하트를 누르면 여기에 모여요." />
        : <FeedGrid items={q.data} />}
    </section>
  );
}

// ───────── 만든 요리 기록 ─────────
function Cooks() {
  const { user } = useAuth();
  const q = useAsync(() => api.cooks.list(), [user?.id]);
  const list = (q.data ?? []).slice().sort((a, b) => b.cookedAt.localeCompare(a.cookedAt));
  return (
    <section id="cooks" aria-labelledby="cooks-title" className="scroll-mt-24">
      <SectionTitle><span id="cooks-title">만든 요리</span></SectionTitle>
      {q.loading ? <CardGridSkeleton count={3} /> : q.error ? <ErrorState error={q.error} onRetry={q.reload} compact />
        : !list.length ? <EmptyState emoji="🍳" title="아직 기록한 요리가 없어요" body="요리를 끝내고 ‘만든 요리 기록하기’를 누르면 사진과 함께 여기에 모여요." />
        : (
          <div className="grid grid-cols-2 gap-3">
            {list.map((c) => (
              <Link key={c.id} href={`/recipes/${c.recipe.slug}`} className="block">
                <div className="aspect-square overflow-hidden rounded-[22px]"><Cover src={c.photoUrl ?? c.recipe.coverUrl} alt={c.recipe.title} category={c.recipe.category} /></div>
                <p className="mt-2 line-clamp-1 font-serif font-bold">{c.recipe.title}</p>
                <p className="text-[13px] text-muted">{dateText(c.cookedAt)}{c.rating ? ` · ★ ${c.rating}` : ""}{!c.photoUrl ? " · 사진 없음" : ""}</p>
                {c.note && <p className="line-clamp-2 text-[14px]">{c.note}</p>}
              </Link>
            ))}
          </div>
        )}
    </section>
  );
}

// ───────── 장보기(서버) 요약 ─────────
function ShoppingSummary() {
  const { user } = useAuth();
  const q = useAsync(() => api.shopping.get(), [user?.id]);
  const left = q.data?.items.filter((i) => !i.checked).length ?? 0;
  return (
    <section aria-labelledby="shop-title">
      <SectionTitle><span id="shop-title">장보기</span></SectionTitle>
      <Link href="/shopping" className="flex min-h-16 items-center gap-4 rounded-[22px] glass p-5">
        <span aria-hidden className="text-3xl">🛒</span>
        <span className="flex-1">
          {q.loading ? <span className="block text-muted">불러오는 중…</span> : q.error ? <span className="block text-muted">목록을 열어 확인해요</span>
            : <><span className="block font-bold">{left ? `사야 할 재료 ${left}개` : "장보기 목록이 비어 있어요"}</span>
              {q.data && left > 0 && <span className="flex items-center gap-1 text-[14px] text-muted">예상 {won(q.data.estTotalKrw)} <EstimateTag /></span>}</>}
        </span>
        <span aria-hidden className="text-muted">›</span>
      </Link>
    </section>
  );
}

function QuickLinks() {
  const links = [
    { href: "/shopping", emoji: "🛒", label: "장보기" },
    { href: "/plan", emoji: "🗓️", label: "식단" },
    { href: "/me/collections", emoji: "📦", label: "레시피 박스" },
    { href: "/me/recipes", emoji: "📝", label: "내 레시피" },
    { href: "/tools", emoji: "🧮", label: "계산기" },
    { href: "/kitchen/inventory", emoji: "🧂", label: "재고" },
    { href: "/kitchen/tastings", emoji: "🍶", label: "시음 기록" },
    { href: "/brew-recipes", emoji: "📚", label: "양조 레시피" },
  ];
  return (
    <nav aria-label="내 주방 바로 가기" className="mt-5 grid grid-cols-4 gap-2">
      {links.map((l) => (
        <Link key={l.href} href={l.href} className="flex min-h-16 flex-col items-center justify-center gap-1 rounded-[22px] glass p-2 text-[14px] font-semibold">
          <span aria-hidden className="text-2xl">{l.emoji}</span>{l.label}
        </Link>
      ))}
    </nav>
  );
}

// ───────── 발효 중인 병 ─────────
function Batches() {
  const { user } = useAuth();
  const q = useAsync(() => api.batches.list(), [user?.id]);
  const [creating, setCreating] = useState(false);
  const [paywall, setPaywall] = useState(false);
  const [list, setList] = useState<FermentBatch[] | null>(null);
  useEffect(() => { if (q.data) setList(q.data); }, [q.data]);
  const batches = list ?? [];
  const active = batches.filter((b) => b.status === "ACTIVE");
  const done = batches.filter((b) => b.status === "DONE");
  const replace = (b: FermentBatch) => setList((xs) => (xs ?? []).some((x) => x.id === b.id) ? (xs ?? []).map((x) => (x.id === b.id ? b : x)) : [b, ...(xs ?? [])]);

  return (
    <section id="batches" aria-labelledby="batch-title" className="scroll-mt-24">
      <SectionTitle action={<button type="button" onClick={() => setCreating((c) => !c)} className="min-h-12 px-2 text-[14px] font-bold">{creating ? "닫기" : "+ 새 병 시작"}</button>}>
        <span id="batch-title">발효 중인 병</span>
      </SectionTitle>
      {creating && <NewBatch onCreated={(b) => { replace(b); setCreating(false); }} onLimit={() => setPaywall(true)} />}
      {q.loading && !list ? <Skeleton className="h-40" /> : q.error && !list ? <ErrorState error={q.error} onRetry={q.reload} compact />
        : !active.length ? <EmptyState emoji="🫙" title="발효 중인 병이 없어요" body="김치, 장, 빵 반죽, 막걸리처럼 시간이 필요한 것을 기록해 봐요." />
        : <div className="space-y-3">{active.map((b) => <BatchCard key={b.id} b={b} onChange={replace} />)}</div>}
      {done.length > 0 && (
        <details className="mt-4 rounded-[22px] bg-stone">
          <summary className="flex min-h-14 cursor-pointer items-center px-5 font-bold">다 만든 병 {done.length}개</summary>
          <ul className="px-3 pb-3 text-[15px]">{done.map((b) => <li key={b.id}><Link href={`/kitchen/batches/${b.id}`} className="flex min-h-12 items-center px-2 underline-offset-2 hover:underline">{b.name} · {dateText(b.startedAt)} 시작{b.rating ? ` · ★ ${b.rating}` : ""}</Link></li>)}</ul>
        </details>
      )}
      <PaywallSheet open={paywall} onClose={() => setPaywall(false)} reason="무료로는 발효 기록을 한 번에 3개까지 쓸 수 있어요. 구독하면 더 많이 기록할 수 있어요." />
    </section>
  );
}

type TimelineRow = { afterDays: string; text: string };

function NewBatch({ onCreated, onLimit }: { onCreated: (b: FermentBatch) => void; onLimit: () => void }) {
  const [name, setName] = useState("");
  const [kind, setKind] = useState<BatchKind>("KIMCHI");
  const [startedAt, setStartedAt] = useState(() => new Date().toISOString().slice(0, 10));
  const [og, setOg] = useState("");
  const [targetFg, setTargetFg] = useState("");
  const [feedEvery, setFeedEvery] = useState("24");
  const [rows, setRows] = useState<TimelineRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const gravity = GRAVITY_KINDS.includes(kind);
  const starter = kind === "SOURDOUGH_STARTER";

  function prefill(stages: 1 | 2 | 3) {
    const plan = multiStageBrew(1000, stages);
    setRows([
      ...plan.steps.map((st) => ({ afterDays: String(st.day), text: `${st.name}: 쌀·물${st.nurukG ? "·누룩" : ""} 넣기` })),
      { afterDays: String(plan.strainDay), text: "거르기" },
    ]);
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(null);
    try {
      const timeline = rows.filter((r) => r.text.trim() && r.afterDays !== "").map((r) => ({ afterDays: Math.max(0, Number(r.afterDays) || 0), text: r.text.trim() }));
      onCreated(await api.batches.createV3({
        name: name.trim(), kind, startedAt: new Date(startedAt).toISOString(),
        og: gravity && og ? Number(og) : undefined, targetFg: gravity && targetFg ? Number(targetFg) : undefined,
        feedEveryHours: starter && feedEvery ? Number(feedEvery) : undefined, timeline: timeline.length ? timeline : undefined,
      }));
    } catch (e) {
      const k = errorKind(e);
      if (k === "limit" || k === "plan") onLimit(); else setErr(errorMessage(e));
    } finally { setBusy(false); }
  }
  const field = `${inputCls} bg-paper`;
  return (
    <form onSubmit={submit} className="anim-fade mb-4 space-y-3 rounded-[22px] glass p-4">
      <Field label="무엇을 담갔나요?"><input className={field} required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} placeholder="예: 배추김치, 사워도우 르방" /></Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="종류">
          <select className={field} value={kind} onChange={(e) => setKind(e.target.value as BatchKind)}>
            {BATCH_KINDS.map((k) => <option key={k} value={k}>{batchKindLabel[k]}</option>)}
          </select>
        </Field>
        <Field label="시작한 날"><input className={field} type="date" value={startedAt} onChange={(e) => setStartedAt(e.target.value)} /></Field>
      </div>
      {gravity && (
        <div className="grid grid-cols-2 gap-2">
          <Field label="처음 비중(선택)" hint="비중계로 잰 값"><input className={field} inputMode="decimal" placeholder="1.080" value={og} onChange={(e) => setOg(e.target.value)} /></Field>
          <Field label="목표 비중(선택)"><input className={field} inputMode="decimal" placeholder="1.000" value={targetFg} onChange={(e) => setTargetFg(e.target.value)} /></Field>
        </div>
      )}
      {starter && <Field label="먹이 주기(시간마다)" hint="정한 시간이 되면 알림으로 알려 줘요"><input className={field} inputMode="numeric" value={feedEvery} onChange={(e) => setFeedEvery(e.target.value)} /></Field>}
      <fieldset>
        <legend className="text-[15px] font-bold">할 일 일정(선택)</legend>
        {(kind === "MAKGEOLLI" || kind === "YAKJU") && (
          <div className="mt-2 flex flex-wrap gap-2">
            {([1, 2, 3] as const).map((n) => <button key={n} type="button" onClick={() => prefill(n)} className="min-h-12 rounded-full bg-paper px-4 text-[14px] font-semibold">{["단양주", "이양주", "삼양주"][n - 1]} 일정 넣기</button>)}
          </div>
        )}
        <ul className="mt-2 space-y-2">
          {rows.map((r, i) => (
            <li key={i} className="flex gap-2">
              <label className="w-24"><span className="sr-only">며칠 뒤</span><input className={`${field} h-12`} inputMode="numeric" value={r.afterDays} onChange={(e) => setRows(rows.map((x, n) => (n === i ? { ...x, afterDays: e.target.value } : x)))} placeholder="일 뒤" /></label>
              <label className="flex-1"><span className="sr-only">할 일</span><input className={`${field} h-12`} value={r.text} onChange={(e) => setRows(rows.map((x, n) => (n === i ? { ...x, text: e.target.value } : x)))} placeholder="예: 뒤집기" /></label>
              <button type="button" aria-label="이 일정 빼기" onClick={() => setRows(rows.filter((_, n) => n !== i))} className="flex h-12 w-12 items-center justify-center text-muted"><XIcon size={18} /></button>
            </li>
          ))}
        </ul>
        <button type="button" onClick={() => setRows([...rows, { afterDays: "", text: "" }])} className="mt-1 min-h-12 text-[15px] font-bold">+ 일정 더하기</button>
      </fieldset>
      {err && <p role="alert" className="font-semibold">{err}</p>}
      <SecondaryButton type="submit" disabled={busy} className="w-full bg-paper">{busy ? "만드는 중…" : "기록 시작하기"}</SecondaryButton>
    </form>
  );
}

function BatchCard({ b }: { b: FermentBatch; onChange: (b: FermentBatch) => void }) {
  const cur = b.timeline.findIndex((t) => !t.done);
  return (
    <Link href={`/kitchen/batches/${b.id}`} className="block rounded-[22px] glass p-5/40">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-serif text-lg font-bold">{b.name}</h3>
          <p className="text-[14px] text-muted">{batchKindLabel[b.kind] ?? "발효"} · {dateText(b.startedAt)} 시작 · <b className="text-fg">{b.day}일째</b></p>
        </div>
        <span aria-hidden className="text-muted">›</span>
      </div>
      {b.nextAction && <p className="mt-3 rounded-[14px] bg-olive px-4 py-3 text-[15px] text-white"><b>다음 할 일</b> · {dateText(b.nextAction.at)} {b.nextAction.text}</p>}
      {b.nextFeedAt && <p className="mt-2 text-[14px]">다음 먹이 · {dateText(b.nextFeedAt)} {new Date(b.nextFeedAt).getHours()}시</p>}
      {b.stats?.trendText && <p className="mt-2 text-[14px] text-muted">{b.stats.trendText}</p>}
      {b.timeline.length > 0 && <p className="mt-2 text-[13px] text-muted">일정 {b.timeline.filter((t) => t.done).length}/{b.timeline.length}{cur >= 0 ? ` · 지금: ${b.timeline[cur].text}` : ""}</p>}
    </Link>
  );
}

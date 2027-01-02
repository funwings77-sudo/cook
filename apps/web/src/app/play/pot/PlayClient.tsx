"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ApiClientError, cluesSeen, puzzleShareText, puzzleWord, t, type PuzzleState } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { errorMessage } from "@/lib/errors";
import { country, flag } from "@/lib/format";
import { useAsync } from "@/lib/hooks";
import { guestKey, rememberPlayed } from "@/lib/play";
import { Cover } from "@/components/Cover";
import { Screen } from "@/components/ui";
import { EmptyState, ErrorState, Skeleton } from "@/components/states";
import { PageHead } from "@/components/v3ui";
import { Pot } from "@/components/play/Pot";
import { PlayMore } from "@/components/play/PlayMore";
import { PotTalk } from "@/components/play/PotTalk";
import { Tray } from "@/components/play/Tray";
import { dateText } from "@/lib/format";

const SHARE_URL = "https://sotdam.vercel.app/play/pot";

/** 오늘의 한 솥: 재료를 하나씩 보며 요리 맞히기. 판정은 서버가 하고, 푸는 동안 광고나 팝업은 없다 */
export function PlayClient({ initial, past }: { initial?: PuzzleState; past?: string }) {
  const { user, ready } = useAuth();
  const router = useRouter();
  const q = useAsync(() => api.puzzles.today(guestKey(), past), [user?.id, past], ready, `puzzle:${past ?? ""}:${user?.id ?? ""}`, initial);
  const [now, setNow] = useState<PuzzleState | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [shared, setShared] = useState("");
  const answerRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => { setNow(null); }, [q.data]);
  const s = now ?? q.data;
  const end = s?.state === "WON" || s?.state === "LOST";
  useEffect(() => {
    if (!s || !ready) return;
    if (end && !user && !past) rememberPlayed(s.date);
  }, [s, end, user, ready, past]);
  const easy = !!s?.easy;
  const tray = useAsync(() => api.play.today(guestKey()), [user?.id, s?.date], ready && !!end && !past);

  async function act(fn: () => Promise<PuzzleState>, after: (n: PuzzleState) => string) {
    if (busy || !ready) return;
    setBusy(true); setMsg("");
    try {
      const n = await fn();
      setNow(n); setMsg(after(n));
      if (n.state === "WON" || n.state === "LOST") setTimeout(() => answerRef.current?.focus(), 50);
    } catch (e) {
      setMsg(errorMessage(e));
      if (e instanceof ApiClientError && e.status === 409) q.reload(); // 자정이 지나 새 문제가 나왔다
    } finally { setBusy(false); }
  }
  const hint = () => s && act(() => api.puzzles.hint({ guest: guestKey(), date: s.date, shown: s.clues.length, past: !!past }), (n) => t("새 재료: {name}", { name: puzzleWord(n, n.clues[n.clues.length - 1]) }));
  const guess = (choice: string) => s && act(() => api.puzzles.guess({ guest: guestKey(), date: s.date, choice, past: !!past }), (n) =>
    n.state === "WON" ? (n.easy ? t("재료 {n}개 보고 맞혔어요", { n: cluesSeen(n) }) : t("맞혔어요! {n}점", { n: n.score })) : n.state === "LOST" ? t("아쉬워요. 정답을 알려 드릴게요.") : t("{name}은(는) 아니에요. 재료를 하나 더 열었어요.", { name: puzzleWord(n, choice) }));

  async function share() {
    if (!s) return;
    const n = cluesSeen(s);
    const text = puzzleShareText(s, { title: t("솥담 오늘의 한 솥"), result: s.easy ? (s.state === "WON" ? t("재료 {n}개 보고 맞혔어요", { n }) : t("재료 {n}개 보고 정답을 확인했어요", { n })) : s.state === "WON" ? t("{score}점, 재료 {n}개 보고 정답", { score: s.score, n }) : t("{score}점, 재료 {n}개 보고 실패", { score: 0, n }) }, SHARE_URL);
    if (typeof navigator.share === "function" && matchMedia("(pointer: coarse)").matches) {
      try { await navigator.share({ text }); return; } catch (e) { if ((e as Error)?.name === "AbortError") return; }
    }
    try { await navigator.clipboard.writeText(text); setShared(t("결과를 복사했어요. 정답은 들어 있지 않아요.")); } catch { setShared(t("복사하지 못했어요.")); }
  }
  function cook(slug: string) {
    if (s) void api.puzzles.open({ guest: guestKey(), date: s.date }).catch(() => undefined);
    router.push(`/recipes/${slug}`);
  }

  const r = s?.answer?.recipe;
  return (
    <Screen>
      <PageHead title={past ? t("지난 문제") : t("오늘의 한 솥")} soft={past ? dateText(past) : undefined} strong={end ? t("오늘의 요리를 알아봤어요") : t("어떤 요리일까요?")} back="/play" sub={end ? undefined : easy ? t("재료를 보고 어떤 요리인지 골라 보세요.") : t("재료를 적게 보고 맞힐수록 점수가 높아요.")} />
      {!s && q.loading ? <Skeleton className="mt-5 h-[520px] rounded-[24px]" /> : !s && q.error ? <div className="mt-5"><ErrorState error={q.error} onRetry={q.reload} /></div>
        : !s ? <div className="mt-5"><EmptyState emoji="🍲" title={t("오늘 문제를 준비하고 있어요")} body={t("내일 다시 들러 주세요.")} /></div> : (
        <>
          <section aria-label={t("문제")} className="mt-5 rounded-[24px] bg-[#1d1715] p-5 text-white">
            <p className="flex items-center justify-between gap-2 text-[15px] font-bold">
              <span>{s.easy ? (s.state === "WON" ? t("재료 {n}개 보고 맞혔어요", { n: cluesSeen(s) }) : end ? t("재료 {n}개 보고 정답을 확인했어요", { n: cluesSeen(s) }) : t("재료 {n}개를 보고 있어요", { n: s.clues.length })) : s.state === "LOST" ? t("0점") : end ? t("{n}점", { n: s.score }) : t("지금 맞히면 {n}점", { n: s.score })}</span>
              {!end && <span className="text-[#ffd23f]">{t("기회 {n}번", { n: s.triesLeft })}</span>}
            </p>
            <ul aria-label={t("재료")} className="mt-4 flex min-h-[88px] flex-wrap content-start justify-center gap-2">
              {s.clues.map((c) => <li key={c} className="anim-fade rounded-full bg-white px-4 py-2 text-[17px] font-bold text-[#1d1715]">{puzzleWord(s, c)}</li>)}
              {Array.from({ length: s.total - s.clues.length }, (_, i) => <li key={`q${i}`} aria-hidden className="rounded-full border border-dashed border-white/50 px-4 py-2 text-[17px] font-bold text-white/70">?</li>)}
            </ul>
            <Pot className="mx-auto mt-2 h-auto w-[220px]" />
            {!end && (
              <>
                <div className="mt-4 grid grid-cols-2 gap-2">
                  {s.options.map((o) => {
                    const no = s.wrong.includes(o);
                    return (
                      <button key={o} type="button" disabled={no || busy} onClick={() => guess(o)} aria-label={no ? t("{name}, 아니에요", { name: puzzleWord(s, o) }) : undefined}
                        className={`min-h-14 rounded-[16px] px-2 text-[17px] font-bold ${no ? "border border-white/25 text-white/60 line-through" : "bg-[#3a302c] text-white"}`}>{puzzleWord(s, o)}</button>
                    );
                  })}
                </div>
                {s.clues.length < s.total && (
                  <button type="button" onClick={hint} disabled={busy} className="mt-3 min-h-14 w-full rounded-full bg-[#ffd23f] px-5 text-[17px] font-extrabold text-[#1d1715]">{easy ? t("재료 하나 더 보기") : t("재료 하나 더 보기 (15점 줄어요)")}</button>
                )}
              </>
            )}
            <p role="status" className="mt-3 min-h-6 text-center text-[15px] font-semibold">{msg}</p>
          </section>

          {end && s.answer && (
            <section aria-labelledby="pot-answer" className="mt-5">
              {r && <span className="mx-auto block aspect-[4/3] max-h-[34vh] max-w-full overflow-hidden rounded-[24px]"><Cover src={r.coverUrl} className="w-full" alt={s.answer.name} category={r.category} dish={r} iconSize={56} eager /></span>}
              <p className="mt-4 text-[15px] font-bold text-muted"><span aria-hidden>{flag(s.answer.country)}</span> {country(s.answer.country)}</p>
              <h2 id="pot-answer" ref={answerRef} tabIndex={-1} className="dish-title text-[28px] outline-none">{s.answer.name}</h2>
              <p className="mt-2 text-[17px] leading-relaxed">{s.answer.story}</p>
              {r && (
                <>
                  <button type="button" onClick={() => cook(r.slug)} className="sd-press mt-5 min-h-16 w-full rounded-full bg-sd-brand-solid px-6 text-[19px] font-extrabold text-sd-fg-on-brand">{t("이 요리 만들기")}</button>
                  {r.source && <p className="mt-3 text-[13px] text-muted">{t("레시피 출처: {name}", { name: r.source.name })} · {r.source.license}{r.source.url && <> · <a href={r.source.url} target="_blank" rel="noopener noreferrer" className="underline">{t("원문 보기")}</a></>}</p>}
                </>
              )}
              <div className="mt-4 grid grid-cols-2 gap-2">
                <button type="button" onClick={share} className="min-h-12 rounded-full border border-line px-4 text-[16px] font-bold">{t("결과 공유")}</button>
                <Link href="/me/passport" className="flex min-h-12 items-center justify-center rounded-full border border-line px-4 text-[16px] font-bold">{t("내 여권 보기")}</Link>
              </div>
              <p role="status" className="mt-2 min-h-5 text-center text-[14px] text-muted">{shared}</p>
              {!past && <p className="mt-2 text-center text-[15px] text-muted">{t("다음 문제는 밤 12시에 나와요(한국 시간).")}</p>}
              <PotTalk date={s.date} />
            </section>
          )}
          {end && tray.data && <div className="mt-6"><Tray tray={tray.data.tray} /></div>}
          {end && <Link href="/play" className="mt-3 flex min-h-14 items-center justify-center rounded-full border border-line px-5 text-[17px] font-bold">{t("다른 놀이 하나 더")}</Link>}
          {end && <PlayMore />}
        </>
      )}
    </Screen>
  );
}

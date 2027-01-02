"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ApiClientError, cluesSeen, ingredientIcon, puzzleShareText, puzzleWord, t, type PuzzleState } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { errorMessage } from "@/lib/errors";
import { country } from "@/lib/format";
import { useAsync } from "@/lib/hooks";
import { guestKey, rememberPlayed } from "@/lib/play";
import { Cover } from "@/components/Cover";
import { Screen } from "@/components/ui";
import { EmptyState, ErrorState, Skeleton } from "@/components/states";
import { PageHead } from "@/components/v3ui";
import { Ic } from "@/components/Icons";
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
      <PageHead right={s && !end ? <span role="img" aria-label={t("기회 {n}번", { n: s.triesLeft })} className="flex w-full items-center justify-end gap-1 text-[#e5482d]">{Array.from({ length: s.triesLeft }, (_, i) => <Ic key={i} name="heartFill" size={s.triesLeft > 3 ? 11 : 15} exact />)}</span> : undefined} title={past ? t("지난 문제") : t("오늘의 한 솥")} soft={past ? dateText(past) : undefined} strong={end ? t("오늘의 요리를 알아봤어요") : t("어떤 요리일까요?")} back="/play" sub={end ? undefined : easy ? t("재료를 보고 어떤 요리인지 골라 보세요.") : t("재료를 적게 보고 맞힐수록 점수가 높아요.")} />
      {!s && q.loading ? <Skeleton className="mt-5 h-[520px] rounded-[24px]" /> : !s && q.error ? <div className="mt-5"><ErrorState error={q.error} onRetry={q.reload} /></div>
        : !s ? <div className="mt-5"><EmptyState emoji="🍲" title={t("오늘 문제를 준비하고 있어요")} body={t("내일 다시 들러 주세요.")} /></div> : (
        <>
          <section aria-label={t("문제")} className="mt-[18px]">
            {!end && (
              <>
                <ul aria-label={t("재료")} className="grid grid-cols-3 gap-2">
                  {s.clues.map((c) => <li key={c} className="anim-fade flex min-h-[100px] flex-col items-center justify-center gap-[7px] rounded-[20px] bg-sd-brand-weak px-1.5 py-2 text-center text-[16px] font-semibold leading-[21px]"><Ic name={ingredientIcon(c)} size={28} exact />{puzzleWord(s, c)}</li>)}
                  {Array.from({ length: s.total - s.clues.length }, (_, i) => <li key={`q${i}`} aria-hidden className="flex min-h-[100px] items-center justify-center rounded-[20px] bg-stone text-[#a19d94]"><Ic name="question" size={24} exact /></li>)}
                </ul>
                {s.clues.length < s.total && (
                  <button type="button" onClick={hint} disabled={busy} className="mt-2.5 h-12 w-full text-[15px] font-semibold">{easy ? t("재료 하나 더 보기") : t("재료 하나 더 보기 (15점 줄어요)")}</button>
                )}
                <div className="mt-[18px] grid grid-cols-2 gap-2">
                  {s.options.map((o) => {
                    const no = s.wrong.includes(o);
                    return (
                      <button key={o} type="button" disabled={no || busy} onClick={() => guess(o)} aria-label={no ? t("{name}, 아니에요", { name: puzzleWord(s, o) }) : undefined}
                        className={`sd-press min-h-[62px] rounded-[18px] border border-line px-2 text-[16px] font-semibold ${no ? "bg-stone text-muted line-through" : "bg-white"}`}>{puzzleWord(s, o)}</button>
                    );
                  })}
                </div>
              </>
            )}
            <p className="mt-3 flex min-h-[54px] items-center justify-center gap-2 rounded-[17px] bg-sd-brand-weak px-4 text-center text-[16px] font-semibold">
              {s.easy ? (s.state === "WON" ? t("재료 {n}개 보고 맞혔어요", { n: cluesSeen(s) }) : end ? t("재료 {n}개 보고 정답을 확인했어요", { n: cluesSeen(s) }) : t("재료 {n}개를 보고 있어요", { n: s.clues.length })) : s.state === "LOST" ? t("0점") : end ? t("{n}점", { n: s.score }) : t("지금 맞히면 {n}점", { n: s.score })}
            </p>
            <p role="status" className="mt-3 min-h-6 text-center text-[15px] font-semibold">{msg}</p>
          </section>

          {end && s.answer && (
            <section aria-labelledby="pot-answer" className="mt-5">
              {r && <span className="mx-auto block aspect-[4/3] max-h-[34vh] max-w-full overflow-hidden rounded-[24px]"><Cover src={r.coverUrl} className="w-full" alt={s.answer.name} category={r.category} dish={r} iconSize={56} eager /></span>}
              <p className="mt-4 text-[15px] text-muted">{country(s.answer.country)}</p>
              <h2 id="pot-answer" ref={answerRef} tabIndex={-1} className="mt-0.5 text-[25px] font-semibold leading-[34px] tracking-[-0.9px] outline-none">{s.answer.name}</h2>
              <p className="mt-2 text-[16px] leading-[25px]">{s.answer.story}</p>
              {r && (
                <>
                  <button type="button" onClick={() => cook(r.slug)} className="sd-press mt-5 h-[54px] w-full rounded-[17px] bg-sd-brand-solid px-6 text-[17px] font-semibold text-sd-fg-on-brand">{t("이 요리 만들기")}</button>
                  {r.source && <p className="mt-3 text-[13px] text-muted">{t("레시피 출처: {name}", { name: r.source.name })}, {r.source.license}{r.source.url && <>, <a href={r.source.url} target="_blank" rel="noopener noreferrer" className="underline">{t("원문 보기")}</a></>}</p>}
                </>
              )}
              <div className="mt-4 grid grid-cols-2 gap-2">
                <button type="button" onClick={share} className="h-[54px] rounded-[17px] border border-line px-4 text-[16px] font-semibold">{t("결과 공유")}</button>
                <Link href="/me/passport" className="flex min-h-[54px] items-center justify-center rounded-[17px] border border-line px-4 text-center text-[16px] font-semibold">{t("내 여권 보기")}</Link>
              </div>
              <p role="status" className="mt-2 min-h-5 text-center text-[14px] text-muted">{shared}</p>
              {!past && <p className="mt-2 text-center text-[15px] text-muted">{t("다음 문제는 밤 12시에 나와요(한국 시간).")}</p>}
              <PotTalk date={s.date} />
            </section>
          )}
          {end && tray.data && <div className="mt-6"><Tray tray={tray.data.tray} /></div>}
          {end && <Link href="/play" className="mt-3 flex min-h-[54px] items-center justify-center rounded-[17px] border border-line px-5 text-[16px] font-semibold">{t("다른 놀이 하나 더")}</Link>}
          {end && <PlayMore />}
        </>
      )}
    </Screen>
  );
}

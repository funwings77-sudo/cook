"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { t, type PlayTray } from "@sotdam/shared";
import { doneOf, gameOf, gt, isWeekend, leaveRun, memOf, myBest, openRun, QUEST, questGame, sendDone, setMem, setSlow, slowOn, usedDishes, type GameDish, type GameRun } from "@sotdam/shared/games";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { country } from "@/lib/format";
import { useAsync } from "@/lib/hooks";
import { guestKey } from "@/lib/play";
import { isCalm, newId, PLAY_URL, playStore, useGameLocale } from "@/lib/playRoom";
import { GameCanvas } from "@/components/play/GameCanvas";
import { Tray } from "@/components/play/Tray";
import { Cover } from "@/components/Cover";
import { Screen, TopBar } from "@/components/ui";
import { EmptyState, ErrorState, Skeleton } from "@/components/states";

const kst = () => new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10);
const tell = (game: string, e: "start" | "help" | "again" | "to_recipe" | "share" | "open", id?: string) => void api.play.event(game, e, id).catch(() => undefined);

/** 놀이 한 판. 시작할 때 요리 사실과 사진을 모두 받아 두어, 그 뒤에는 끊겨도 끝낼 수 있다 */
export function GameClient({ code, quest, want }: { code: string; quest?: number; want?: string }) {
  const def = gameOf(code)!, l = useGameLocale(), { user, ready } = useAuth(), router = useRouter();
  const q = useAsync(() => api.play.dishes(guestKey()), [user?.id], ready && !!l, `play:dishes:${user?.id ?? ""}`);
  const dishes = useMemo(() => new Map((q.data ?? []).map((d) => [d.code, d])), [q.data]);
  const enough = !!q.data?.length && (!def.need || def.need(q.data)), okLang = l && (l === "ko" || !def.ko);
  const [run, setRun] = useState<GameRun | null>(null), [n, setN] = useState(0), [slow, setSlowUi] = useState(false);
  const cur = useRef<GameRun | null>(null), sent = useRef(""), helps = useRef(0);
  const redraw = useCallback(() => setN((x) => x + 1), []);

  const open = useCallback((fresh: boolean) => {
    const calm = isCalm(), s = slowOn(playStore, calm), day = kst();
    const r = openRun(playStore, def, { dishes: [...dishes.values()], id: newId(), now: Date.now(), slow: s, calm, weekend: isWeekend(day), today: day, fresh, want });
    cur.current = r; helps.current = 0; setSlowUi(s); setRun(r);
    tell(code, "start");
    // 이 판에 나올 사진을 미리 받는다
    for (const k of usedDishes(r.s, new Set(dishes.keys()))) { const p = dishes.get(k)?.photo; if (p) new Image().src = p; }
  }, [code, def, dishes, want]);
  useEffect(() => { cur.current = null; setRun(null); }, [l]); // 언어를 바꾸면 새 글로 다시 연다
  useEffect(() => { if (enough && okLang && !cur.current) { tell(code, "open"); open(false); } }, [enough, okLang, open, code]);
  // 나가거나 숨길 때 하던 판을 남긴다(10분 안에 돌아오면 이어서)
  useEffect(() => {
    const keep = () => { if (cur.current) leaveRun(playStore, cur.current, Date.now()); };
    const hide = () => { if (document.hidden) keep(); };
    document.addEventListener("visibilitychange", hide); window.addEventListener("pagehide", keep);
    return () => { keep(); document.removeEventListener("visibilitychange", hide); window.removeEventListener("pagehide", keep); };
  }, []);
  useEffect(() => {
    if (!run) return;
    if (run.c.helps > helps.current) { helps.current = run.c.helps; tell(code, "help"); }
    // 원정 지도에서 고른 곳의 놀이를 연다
    const go = (run.s as { go?: unknown }).go;
    if (code === "quest" && typeof go === "number" && go >= 0) { (run.s as { go: number }).go = -1; router.push(`/play/g/${questGame(go, l === "ko")}?quest=${go}`); }
  }, [run, n, code, router, l]);

  const over = run?.over;
  const [best, setBest] = useState<string | null>(null), [tray, setTray] = useState<PlayTray | null>(null);
  useEffect(() => {
    if (!run || !over || sent.current === run.id) return;
    sent.current = run.id;
    setBest(myBest(playStore, run));
    leaveRun(playStore, run, Date.now());
    const now = new Date(), g = guestKey();
    if (quest !== undefined) {
      const m = memOf(playStore, "quest"), at = Math.max(Number(m.at ?? 0), quest + 1);
      setMem(playStore, "quest", { ...m, at });
      if (quest === QUEST.length - 1 && !m.sent) { setMem(playStore, "quest", { ...m, at, sent: true }); void sendDone(playStore, api.play.finish, { game: "quest", b: { ...doneOf(run, now, g), id: newId(), score: undefined } }); }
    }
    void sendDone(playStore, api.play.finish, { game: code, b: doneOf(run, now, g) }).then((r) => r && setTray(r.tray));
  }, [run, over, code, quest]);
  // 원정을 처음부터 다시 하면 마침 표시도 지운다
  useEffect(() => { if (run && code === "quest" && !Number(run.c.mem.at ?? 0) && run.c.mem.sent) delete run.c.mem.sent; }, [run, n, code]);

  const again = () => { tell(code, "again"); setTray(null); open(true); scrollTo({ top: 0 }); };
  const turn = () => {
    const on = !slow;
    setSlow(playStore, on); setSlowUi(on);
    if (run) run.c.env.slow = on;
  };
  const title = l ? gt(def.title) : def.title, v = run && !over ? run.view() : null;

  if (l === false || (l && !okLang)) return <Screen><TopBar title={t("놀이방")} backHref="/play" /><EmptyState emoji="🍲" title={t("이 놀이는 아직 이 언어로 준비하지 못했어요")} body={t("다른 놀이를 골라 주세요.")} /><Back /></Screen>;
  return (
    <Screen>
      <TopBar title={title} backHref={quest !== undefined ? "/play/g/quest" : "/play"} />
      {over && run ? <Result run={run} dish={dishes.get(over.dish)!} best={best} tray={tray} quest={quest} again={again} />
        : !run ? q.error && !q.data ? <div className="mt-5"><ErrorState error={q.error} onRetry={q.reload} /></div>
          : q.data && !enough ? <><EmptyState emoji="🍲" title={t("지금은 이 놀이에 낼 요리가 모자라요")} body={t("못 먹는 재료가 든 요리를 빼면 남는 것이 적을 수 있어요. 다른 놀이를 골라 주세요.")} /><Back /></>
            : <Skeleton className="mt-3 h-[520px] rounded-[24px]" />
          : (
            <>
              <div className="mb-3 mt-2 flex items-start justify-between gap-3">
                <p className="text-[15px] leading-[23px] text-muted">{gt(def.desc)}</p>
                {v?.count && <b className="flex h-[30px] shrink-0 items-center rounded-[10px] bg-sd-brand-weak px-[11px] text-[14px] font-semibold">{v.count}</b>}
              </div>
              <GameCanvas run={run} dishes={dishes} redraw={redraw} tick={n} />
              {def.timing && <button type="button" aria-pressed={slow} onClick={turn} className="mt-2 min-h-[54px] w-full rounded-[17px] border border-line px-4 text-[16px] font-semibold">{slow ? t("보통 빠르기로") : t("천천히 하기")}</button>}
              <p className="mt-4 text-center text-[14px] text-muted">{gt(def.help)}</p>
            </>
          )}
    </Screen>
  );
}
const Back = () => <Link href="/play" className="mt-4 flex min-h-[54px] items-center justify-center rounded-[17px] bg-sd-brand-solid px-6 text-[17px] font-semibold text-sd-fg-on-brand">{t("놀이방으로")}</Link>;

/** 공통 결과: 사진 → 나라 · 시간 → 결과 한 문장 → 소개 → 이 요리 만들기 → 한 판 더 · 공유 → 출처 */
function Result({ run, dish: d, best, tray, quest, again }: { run: GameRun; dish: GameDish; best: string | null; tray: PlayTray | null; quest?: number; again: () => void }) {
  const over = run.over!, ref = useRef<HTMLHeadingElement>(null), [said, setSaid] = useState(""), code = run.def.code, name = gt(d.name);
  useEffect(() => { ref.current?.focus({ preventScroll: true }); scrollTo({ top: 0 }); }, [run]);
  async function share() {
    const text = `${t("솥담 놀이방")}, ${gt(run.def.title)}\n${over.share}\n${PLAY_URL}`;
    if (typeof navigator.share === "function" && matchMedia("(pointer: coarse)").matches) {
      try { await navigator.share({ text }); tell(code, "share"); return; } catch (e) { if ((e as Error)?.name === "AbortError") return; }
    }
    try { await navigator.clipboard.writeText(text); tell(code, "share"); setSaid(t("결과를 복사했어요. 정답은 들어 있지 않아요.")); } catch { setSaid(t("복사하지 못했어요.")); }
  }
  const pc = d.photoCredit, h = Math.floor(d.minutes / 60), m = d.minutes % 60;
  return (
    <section aria-labelledby="play-over" className="anim-fade mt-2">
      <span className="mx-auto block aspect-[4/3] max-h-[40vh] max-w-full overflow-hidden rounded-[24px]"><Cover src={d.photo} alt={name} food eager className="w-full" /></span>
      <p className="mt-4 text-[15px] text-muted">{country(d.country)}, {h ? (m ? t("{h}시간 {m}분", { h, m }) : t("{h}시간", { h })) : t("{n}분", { n: d.minutes })}</p>
      <h2 id="play-over" ref={ref} tabIndex={-1} className="mt-0.5 text-[25px] font-semibold leading-[34px] tracking-[-0.9px] outline-none">{over.text}</h2>
      {best && <p className="mt-2 inline-block rounded-[10px] bg-sd-brand-weak px-3 py-1 text-[15px] font-semibold">{best}</p>}
      {over.line && <p className="mt-2 text-[16px]">{over.line}</p>}
      <p className="mt-2 text-[16px] leading-relaxed"><b>{name}</b>, {gt(d.intro)}</p>
      <Link href={`/recipes/${d.slug}`} onClick={() => tell(code, "to_recipe", run.id)} className="sd-press mt-4 flex min-h-[54px] items-center justify-center rounded-[17px] bg-sd-brand-solid px-6 text-[17px] font-semibold text-sd-fg-on-brand">{t("이 요리 만들기")}</Link>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {quest !== undefined ? <Link href="/play/g/quest" className={small}>{t("지도로 돌아가기")}</Link> : <button type="button" onClick={again} className={small}>{t("한 판 더")}</button>}
        <button type="button" onClick={share} className={small}>{t("결과 공유")}</button>
      </div>
      <p role="status" className="mt-2 min-h-5 text-center text-[14px] text-muted">{said}</p>
      {d.source && <p className="text-[14px] text-muted">{t("레시피 출처: {name}", { name: d.source.name ?? "" })}, {d.source.license}{d.source.url && <>, <a href={d.source.url} target="_blank" rel="noopener noreferrer" className="underline">{t("원문 보기")}</a></>}</p>}
      {pc && <p className="mt-1 text-[14px] text-muted">{t("사진")}: {pc.url ? <a href={pc.url} target="_blank" rel="noopener noreferrer" className="underline">{pc.author || t("출처")}</a> : pc.author}, {pc.license}, {t("화면에 맞게 잘랐어요")}</p>}
      {tray && <div className="mt-6"><Tray tray={tray} /></div>}
      <Link href="/play" className="mt-4 flex min-h-[54px] items-center justify-center rounded-[17px] border border-line text-[16px] font-semibold">{t("다른 놀이 고르기")}</Link>
    </section>
  );
}
const small = "flex min-h-[54px] items-center justify-center rounded-[17px] border border-line px-4 text-[16px] font-semibold";

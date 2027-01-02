"use client";
import { useState } from "react";
import { countryName, type PlayContentView, type PlayFacts, type PlayStats } from "@sotdam/shared";
import { GAME_GROUPS, GAMES, gameOf, todayGame } from "@sotdam/shared/games";
import { Async, Badge, Button, Card, Empty, Notice, PageHeader, Stat, TableWrap } from "@/components/ui";
import { api, errorMessage, WEB_URL } from "@/lib/api";
import { num } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";

const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
const STATUS = { DRAFT: "확인 전", REVIEW: "한 사람 확인", LIVE: "나가는 중", STALE: "레시피 바뀜" } as const;
type Run = (fn: () => Promise<unknown>, ok: string) => Promise<boolean>;

/** 놀이방: 수치 → 놀이 숨기기 · 날짜 고르기 → 요리 사실 검수(두 사람 확인) */
export default function PlayRoomPage() {
  const list = useLoad(() => api.master.playContents(), []), stats = useLoad(() => api.master.playStats(14), []);
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState<{ tone: "ok" | "danger"; text: string } | null>(null);
  const run: Run = async (fn, ok) => {
    setBusy(true); setMsg(null);
    try { await fn(); setMsg({ tone: "ok", text: ok }); list.reload(); stats.reload(); return true; }
    catch (e) { setMsg({ tone: "danger", text: errorMessage(e) }); return false; }
    finally { setBusy(false); }
  };
  return (
    <>
      <PageHeader title="놀이방" desc="놀이 54가지가 쓰는 요리 사실을 확인해요. 확인한 요리만 놀이에 나가요."
        actions={<Button variant="dark" size="lg" busy={busy} onClick={() => run(() => api.master.playCandidates(10), "후보를 뽑았어요. 고치고 두 사람이 확인해야 나가요.")}>후보 10개 뽑기</Button>} />
      <div className="space-y-4">
        {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
        <Async state={stats} rows={4}>{(s) => <Numbers s={s} busy={busy} run={run} />}</Async>
        <Async state={list} rows={6}>
          {(xs) => xs.length === 0 ? <Empty title="요리 사실이 없어요" /> : <div className="space-y-3">{xs.map((x) => <Content key={`${x.id}-${x.status}-${x.reviewedAt ?? ""}`} x={x} busy={busy} run={run} />)}</div>}
        </Async>
      </div>
    </>
  );
}

function Numbers({ s, busy, run }: { s: PlayStats; busy: boolean; run: Run }) {
  const at = new Map(s.games.map((g) => [g.game, g])), finished = s.games.reduce((a, g) => a + g.finishes, 0), toRecipe = s.games.reduce((a, g) => a + g.toRecipe, 0);
  const A = s.puzzle.find((v) => v.variant === "A"), B = s.puzzle.find((v) => v.variant === "B");
  return (
    <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label={`놀이한 사람(최근 ${s.days}일)`} value={num(s.people)} sub={`끝낸 판 ${num(finished)}`} />
        <Stat label="레시피로 간 비율" value={`${pct(toRecipe, finished)}%`} sub="끝낸 판 가운데" />
        <Stat label="하루 안에 만든 사람" value={num(s.cookedIn24h)} sub="놀이에 나온 요리를 기록" />
        <Stat label="7일 뒤 다시 온 비율" value={`${pct(s.returned, s.cohort)}%`} sub={`${num(s.cohort)}명 중`} />
      </div>
      <Card title="오늘의 한 솥: 보통과 쉬운 버전" desc="쉬운 버전은 재료 2개부터 보이고 보기가 4개예요. 사람마다 한쪽만 봐요. 2주쯤 모은 뒤 정해 주세요.">
        <TableWrap><table className="w-full text-[14px]">
          <thead><tr className="text-left text-muted"><th className="py-2">버전</th><th>시작</th><th>끝까지</th><th>맞힘</th><th>레시피 열기</th></tr></thead>
          <tbody>{([["보통", A], ["쉬움", B]] as const).map(([n, v]) => <tr key={n} className="border-t"><td className="py-2 font-bold">{n}</td><td>{num(v?.started ?? 0)}</td><td>{num(v?.finished ?? 0)} ({pct(v?.finished ?? 0, v?.started ?? 0)}%)</td><td>{num(v?.won ?? 0)} ({pct(v?.won ?? 0, v?.finished ?? 0)}%)</td><td>{num(v?.openedRecipe ?? 0)} ({pct(v?.openedRecipe ?? 0, v?.finished ?? 0)}%)</td></tr>)}</tbody>
        </table></TableWrap>
      </Card>
      <Schedule s={s} busy={busy} run={run} />
      <Card title="놀이별 수치" desc="숨기면 놀이방 메뉴와 오늘의 놀이에서 빠져요.">
        {GAME_GROUPS.map((gr) => (
          <details key={gr.code} className="border-t py-2">
            <summary className="cursor-pointer py-1 font-bold">{gr.title}</summary>
            <TableWrap><table className="w-full text-[14px]">
              <thead><tr className="text-left text-muted"><th className="py-2">놀이</th><th>시작</th><th>끝낸 비율</th><th>한 판 더</th><th>도움</th><th>공유</th><th>레시피</th><th>가운데 시간</th><th>평균 실수</th><th /></tr></thead>
              <tbody>{GAMES.filter((g) => g.group === gr.code).map((g) => {
                const x = at.get(g.code), off = !!x?.hidden;
                return <tr key={g.code} className="border-t"><td className="py-2 font-bold">{g.title}{off && <> <Badge>숨김</Badge></>}</td><td>{num(x?.starts ?? 0)}</td><td>{pct(x?.finishes ?? 0, x?.starts ?? 0)}%</td><td>{num(x?.again ?? 0)}</td><td>{num(x?.helps ?? 0)}</td><td>{num(x?.shares ?? 0)}</td><td>{num(x?.toRecipe ?? 0)}</td><td>{Math.round((x?.medianMs ?? 0) / 1000)}초</td><td>{(x?.mistakes ?? 0).toFixed(1)}</td>
                  <td><Button variant="outline" busy={busy} onClick={() => run(() => api.master.hidePlayGame(g.code, !off), off ? "다시 보여요." : "숨겼어요.")}>{off ? "보이기" : "숨기기"}</Button></td></tr>;
              })}</tbody>
            </table></TableWrap>
          </details>
        ))}
      </Card>
    </>
  );
}

/** 오늘의 놀이: 정하지 않은 날은 요일 순서대로 나간다 */
function Schedule({ s, busy, run }: { s: PlayStats; busy: boolean; run: Run }) {
  const day = new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10);
  const [date, setDate] = useState(day), [game, setGame] = useState(GAMES[0].code), set = new Map(s.schedule.map((x) => [x.date, x.game]));
  const week = Array.from({ length: 7 }, (_, i) => new Date(Date.parse(`${day}T00:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10));
  return (
    <Card title="오늘의 놀이" desc="정하지 않은 날은 요일마다 돌아가며 나가요.">
      <ul className="grid gap-2 md:grid-cols-7">{week.map((d) => <li key={d} className="rounded-[14px] border p-3 text-[14px]"><span className="text-muted">{d.slice(5)}</span><b className="block">{gameOf(todayGame(d, "ko", set.get(d)))?.title}</b>{set.has(d) && <Badge tone="olive">직접 정함</Badge>}</li>)}</ul>
      <form className="mt-4 flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); void run(() => api.master.setPlayDay(date, game), `정했어요. ${date}: ${gameOf(game)?.title}`); }}>
        <label className="text-[14px]">날짜<input type="date" min={day} className="input mt-1 block" value={date} onChange={(e) => setDate(e.target.value)} required /></label>
        <label className="text-[14px]">놀이<select className="input mt-1 block" value={game} onChange={(e) => setGame(e.target.value)}>{GAMES.map((g) => <option key={g.code} value={g.code}>{g.title}</option>)}</select></label>
        <Button type="submit" variant="dark" busy={busy}>정하기</Button>
        {set.has(date) && <Button type="button" variant="outline" busy={busy} onClick={() => run(() => api.master.setPlayDay(date, ""), "요일 순서로 되돌렸어요.")}>되돌리기</Button>}
      </form>
    </Card>
  );
}

function Content({ x, busy, run }: { x: PlayContentView; busy: boolean; run: Run }) {
  const [edit, setEdit] = useState(false), f = x.facts;
  return (
    <Card title={`${f.name} · ${countryName[f.country] ?? f.country}`}
      desc={[x.reviewer && `첫째 확인: ${x.reviewer}`, x.secondReviewer && `둘째 확인: ${x.secondReviewer}`, x.reviewedAt && x.reviewedAt.slice(0, 10)].filter(Boolean).join(" · ") || "아직 확인한 사람이 없어요"}
      actions={<Badge tone={x.status === "LIVE" ? "olive" : "neutral"}>{STATUS[x.status]}</Badge>}>
      {x.note && <Notice tone="danger">{x.note}</Notice>}
      {x.problems.length > 0 && <Notice tone="danger"><b>내보내기 전에 고쳐 주세요</b><ul className="list-disc pl-5">{x.problems.map((p) => <li key={p}>{p}</li>)}</ul></Notice>}
      {x.reports.length > 0 && <Notice tone="danger">이 재료도 들어간다고 알려 온 것: {x.reports.map((r) => `${r.ingredient} ${r.count}번`).join(", ")}</Notice>}
      {edit ? <Editor x={x} busy={busy} run={run} done={() => setEdit(false)} /> : (
        <div className="grid gap-4 md:grid-cols-2">
          <dl className="space-y-1 text-[15px]">
            <div><dt className="inline text-muted">대표 재료 </dt><dd className="inline font-bold">{f.ing.join(", ")}</dd></div>
            <div><dt className="inline text-muted">안 들어가는 재료 </dt><dd className="inline">{f.not.join(", ")}</dd></div>
            <div><dt className="inline text-muted">소개 </dt><dd className="inline">{f.intro}</dd></div>
            <div><dt className="inline text-muted">시간 </dt><dd className="inline">{f.minutes}분{f.timeChecked ? "" : " (시간 비교 놀이에는 안 나감)"}</dd></div>
            {f.order && <div><dt className="text-muted">순서</dt><dd><ol className="list-decimal pl-5">{f.order.map((o) => <li key={o}>{o}</li>)}</ol></dd></div>}
          </dl>
          <details className="text-[14px]"><summary className="cursor-pointer font-bold">레시피와 맞춰 보기: {x.recipeTitle ?? "레시피 없음"}</summary>
            <p className="mt-2 text-muted">{x.sourceName} · {x.license} · {x.recipeMinutes}분{x.minutesEstimated ? "(추정)" : ""}</p>
            <p className="mt-2">{x.recipeIngredients.join(", ")}</p>
            <ol className="mt-2 list-decimal space-y-1 pl-5">{x.recipeSteps.map((t, i) => <li key={i}>{t}</li>)}</ol>
            {x.recipeSlug && <a className="mt-2 inline-block underline" href={`${WEB_URL}/recipes/${x.recipeSlug}`} target="_blank" rel="noopener noreferrer">레시피 열기</a>}
          </details>
          <div className="flex flex-wrap gap-2 md:col-span-2">
            {x.status !== "LIVE" && <Button variant="dark" busy={busy} disabled={x.problems.length > 0} onClick={() => run(() => api.master.setPlayContent(x.id, "APPROVE"), x.status === "REVIEW" ? "두 사람이 확인해 내보냈어요." : "확인했어요. 다른 한 사람이 더 확인해야 나가요.")}>{x.status === "REVIEW" ? "둘째 확인하고 내보내기" : "맞아요, 확인했어요"}</Button>}
            {x.status !== "DRAFT" && <Button variant="outline" busy={busy} onClick={() => run(() => api.master.setPlayContent(x.id, "DRAFT"), "놀이에서 내렸어요.")}>내리기</Button>}
            <Button variant="outline" busy={busy} onClick={() => setEdit(true)}>고치기</Button>
          </div>
        </div>
      )}
    </Card>
  );
}

function Editor({ x, busy, run, done }: { x: PlayContentView; busy: boolean; run: Run; done: () => void }) {
  const f = x.facts, split = (s: string, by: string) => s.split(by).map((v) => v.trim()).filter(Boolean);
  const [v, set] = useState({ name: f.name, intro: f.intro, minutes: String(f.minutes), timeChecked: f.timeChecked, ing: f.ing.join(", "), not: f.not.join(", "), order: (f.order ?? []).join("\n"), hero: f.hero ?? "" });
  const text = (k: "name" | "intro" | "minutes" | "ing" | "not" | "hero", label: string) => <label className="block text-[14px]">{label}<input className="input mt-1 w-full" value={v[k]} onChange={(e) => set({ ...v, [k]: e.target.value })} required={k !== "hero"} /></label>;
  return (
    <form className="space-y-3" onSubmit={async (e) => {
      e.preventDefault();
      const order = split(v.order, "\n"), b: PlayFacts = { ...f, name: v.name.trim(), intro: v.intro.trim(), minutes: Number(v.minutes) || 0, timeChecked: v.timeChecked, ing: split(v.ing, ","), not: split(v.not, ","), order: order.length ? order : null, hero: v.hero.trim() || null };
      if (await run(() => api.master.savePlayContent(x.id, b), "저장했어요. 다시 두 사람이 확인해야 나가요.")) done();
    }}>
      {text("name", "요리 이름")}{text("intro", "한 줄 소개")}{text("minutes", "걸리는 시간(분)")}
      <label className="flex items-center gap-2 text-[14px]"><input type="checkbox" checked={v.timeChecked} onChange={(e) => set({ ...v, timeChecked: e.target.checked })} />시간을 원문에서 확인했어요(시간 비교 놀이에 나가요)</label>
      {text("ing", "대표 재료 4개(쉼표로)")}{text("not", "어느 레시피에도 안 들어가는 재료(쉼표로)")}{text("hero", "짝꿍 재료(그림 있는 것, 없으면 비움)")}
      <label className="block text-[14px]">순서 네 문장(한 줄에 하나, 없으면 비움)<textarea className="input mt-1 min-h-32 w-full" value={v.order} onChange={(e) => set({ ...v, order: e.target.value })} /></label>
      <div className="flex gap-2"><Button type="submit" variant="dark" busy={busy}>저장</Button><Button type="button" variant="outline" onClick={done}>그만두기</Button></div>
    </form>
  );
}

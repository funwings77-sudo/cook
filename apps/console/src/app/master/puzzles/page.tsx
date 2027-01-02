"use client";
import { useState } from "react";
import { countryName, type PlaySwitch, type PuzzleAdminView, type ScrambleAdminView } from "@sotdam/shared";
import { Async, Badge, Button, Card, Empty, Notice, PageHeader, Stat, TableWrap } from "@/components/ui";
import { api, errorMessage, WEB_URL } from "@/lib/api";
import { num } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";

const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
const STATUS = { DRAFT: "확인 전", APPROVED: "확인함", HIDDEN: "숨김" } as const;

/** 오늘의 한 솥: 문제 검수(후보 뽑기 → 고치기 → 확인)와 다음 단계로 넘어갈 기준 수치 */
export default function PuzzlesPage() {
  const list = useLoad(() => api.master.puzzles(), []);
  const stats = useLoad(() => api.master.puzzleStats(14), []);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "danger"; text: string } | null>(null);

  async function run(fn: () => Promise<unknown>, ok: string) {
    setBusy(true); setMsg(null);
    try { await fn(); setMsg({ tone: "ok", text: ok }); list.reload(); return true; }
    catch (e) { setMsg({ tone: "danger", text: errorMessage(e) }); return false; }
    finally { setBusy(false); }
  }

  return (
    <>
      <PageHeader title="오늘의 한 솥" desc="재료를 보고 요리를 맞히는 하루 한 문제예요. 확인한 문제만 나가요."
        actions={<Button variant="dark" size="lg" busy={busy} onClick={() => run(() => api.master.puzzleCandidates(10), "후보를 뽑았어요. 고치고 확인해야 나가요.")}>후보 10개 뽑기</Button>} />
      <div className="space-y-4">
        {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
        <Async state={stats} rows={2}>
          {(s) => (
            <>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <Stat label={`푼 사람(최근 ${s.days}일)`} value={num(s.started)} sub={`맞힌 사람 ${num(s.won)}`} />
                <Stat label="끝까지 푼 비율" value={`${pct(s.finished, s.started)}%`} sub="기준 60%" tone={s.started && pct(s.finished, s.started) >= 60 ? "olive" : undefined} />
                <Stat label="레시피를 연 비율" value={`${pct(s.openedRecipe, s.finished)}%`} sub="끝까지 푼 사람 중 · 기준 15%" tone={s.finished && pct(s.openedRecipe, s.finished) >= 15 ? "olive" : undefined} />
                <Stat label="7일 뒤 다시 온 비율" value={`${pct(s.returned, s.cohort)}%`} sub={`${num(s.cohort)}명 중 · 기준 15%`} tone={s.cohort && pct(s.returned, s.cohort) >= 15 ? "olive" : undefined} />
              </div>
              {s.byDay.length > 0 && (
                <Card title="날마다">
                  <TableWrap>
                    <table className="w-full text-[14px]">
                      <thead><tr className="text-left text-muted"><th className="py-2">날짜</th><th>정답</th><th>시작</th><th>끝</th><th>맞힘</th><th>레시피</th><th>평균 점수</th></tr></thead>
                      <tbody>{s.byDay.map((d) => <tr key={`${d.date}-${d.answer}`} className="border-t"><td className="py-2">{d.date}</td><td>{d.answer}</td><td>{num(d.started)}</td><td>{num(d.finished)}</td><td>{num(d.won)}</td><td>{num(d.openedRecipe)}</td><td>{d.avgScore}</td></tr>)}</tbody>
                    </table>
                  </TableWrap>
                </Card>
              )}
            </>
          )}
        </Async>
        <NextStage />
        <Scrambles />
        <Async state={list} rows={6}>
          {(xs) => xs.length === 0 ? <Empty title="문제가 없어요" /> : (
            <div className="space-y-3">{xs.map((z) => <PuzzleCard key={`${z.id}-${z.status}`} z={z} busy={busy} run={run} />)}</div>
          )}
        </Async>
      </div>
    </>
  );
}

const SWITCH: Record<PlaySwitch, { title: string; desc: string }> = {
  PAST: { title: "지난 문제", desc: "무료는 하루 1개, 구독 회원은 모두 풀어요. 구독을 시험하는 4단계 기능이에요." },
  WEEK: { title: "이번 주 한 솥 모임", desc: "지난주 정답 가운데 레시피를 가장 많이 연 요리를 함께 만들어요. 5단계 기능이에요." },
  SCRAMBLE: { title: "뒤죽박죽 조리법", desc: "섞인 조리 단계를 순서대로 놓아요. 아래에서 확인한 문제만 나가요. 5단계 기능이에요." },
};

/** 다음 단계 기능 켜기: 기준 수치를 보고 사람이 정한다 */
function NextStage() {
  const q = useLoad(() => api.master.playSwitches(), []);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  async function turn(name: PlaySwitch, on: boolean) {
    setBusy(true); setErr("");
    try { await api.master.setPlaySwitch(name, on); q.reload(); } catch (e) { setErr(errorMessage(e)); } finally { setBusy(false); }
  }
  return (
    <Card title="다음 단계 기능" desc="위의 기준 수치를 2주쯤 확인한 뒤 켜는 것을 권해요. 켜면 웹과 앱에 바로 보여요.">
      {err && <Notice tone="danger">{err}</Notice>}
      <Async state={q} rows={3}>
        {(xs) => (
          <ul className="divide-y">
            {xs.map((x) => (
              <li key={x.name} className="flex items-center gap-4 py-3">
                <div className="min-w-0 flex-1"><p className="font-bold">{SWITCH[x.name].title}</p><p className="text-[14px] text-muted">{SWITCH[x.name].desc}</p></div>
                <Badge tone={x.enabled ? "olive" : "neutral"}>{x.enabled ? "켜짐" : "꺼짐"}</Badge>
                <Button variant="outline" busy={busy} onClick={() => turn(x.name, !x.enabled)}>{x.enabled ? "끄기" : "켜기"}</Button>
              </li>
            ))}
          </ul>
        )}
      </Async>
    </Card>
  );
}

function Scrambles() {
  const q = useLoad(() => api.master.scrambles(), []);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  async function run(fn: () => Promise<unknown>) {
    setBusy(true); setErr("");
    try { await fn(); q.reload(); } catch (e) { setErr(errorMessage(e)); } finally { setBusy(false); }
  }
  return (
    <Card title="뒤죽박죽 조리법 문제" desc="순서가 바뀌어도 되는 단계가 있으면 합치거나 지워 주세요. 한 줄에 한 단계, 4~6개예요."
      actions={<Button variant="outline" busy={busy} onClick={() => run(() => api.master.scrambleCandidates())}>정답 요리에서 후보 뽑기</Button>}>
      {err && <Notice tone="danger">{err}</Notice>}
      <Async state={q} rows={2}>
        {(xs) => xs.length === 0 ? <p className="text-[14px] text-muted">아직 문제가 없어요.</p> : <div className="divide-y">{xs.map((x) => <ScrambleRow key={`${x.id}-${x.status}`} x={x} busy={busy} run={run} />)}</div>}
      </Async>
    </Card>
  );
}

function ScrambleRow({ x, busy, run }: { x: ScrambleAdminView; busy: boolean; run: (fn: () => Promise<unknown>) => Promise<void> }) {
  const [text, setText] = useState(x.steps.join("\n"));
  const save = (status: ScrambleAdminView["status"]) => run(() => api.master.saveScramble(x.id, { steps: text.split("\n").map((s) => s.trim()).filter(Boolean), status }));
  return (
    <details className="py-3">
      <summary className="flex cursor-pointer items-center gap-3"><span className="flex-1 font-bold">{x.title}</span><Badge tone={x.status === "APPROVED" ? "olive" : "neutral"}>{STATUS[x.status]}</Badge></summary>
      <textarea aria-label={`${x.title} 단계`} className="input mt-3 min-h-40 w-full" value={text} onChange={(e) => setText(e.target.value)} />
      <p className="mt-2 text-[14px] text-muted">원래 순서: {x.recipeSteps.map((s, i) => `${i + 1}. ${s}`).join("  ")}</p>
      <div className="mt-3 flex gap-2">
        <Button variant="dark" busy={busy} onClick={() => save("APPROVED")}>확인하고 내보내기</Button>
        <Button variant="outline" busy={busy} onClick={() => save("HIDDEN")}>숨기기</Button>
      </div>
    </details>
  );
}

function PuzzleCard({ z, busy, run }: { z: PuzzleAdminView; busy: boolean; run: (fn: () => Promise<unknown>, ok: string) => Promise<boolean> }) {
  const [edit, setEdit] = useState(false);
  const [f, setF] = useState({ answer: z.answer, clues: z.clues.join(", "), options: z.options.join(", "), story: z.story, difficulty: z.difficulty });
  const split = (s: string) => s.split(",").map((x) => x.trim()).filter(Boolean);
  const used = z.days.length > 0;
  return (
    <Card title={`${z.answer} · ${countryName[z.country] ?? z.country}`}
      desc={`난이도 ${z.difficulty}${z.reviewer ? ` · 확인: ${z.reviewer}` : ""}${used ? ` · 나간 날: ${z.days.slice(0, 3).join(", ")}` : ""}`}
      actions={<Badge tone={z.status === "APPROVED" ? "olive" : "neutral"}>{STATUS[z.status]}</Badge>}>
      {edit ? (
        <form className="space-y-3" onSubmit={async (e) => {
          e.preventDefault();
          if (await run(() => api.master.savePuzzle(z.id, { answer: f.answer, clues: split(f.clues), options: split(f.options), story: f.story, difficulty: f.difficulty }), "저장했어요.")) setEdit(false);
        }}>
          <label className="block text-[14px]">정답<input className="input mt-1 w-full" value={f.answer} onChange={(e) => setF({ ...f, answer: e.target.value })} /></label>
          <label className="block text-[14px]">재료 6개(흔한 것부터, 쉼표로)<input className="input mt-1 w-full" value={f.clues} onChange={(e) => setF({ ...f, clues: e.target.value })} /></label>
          <label className="block text-[14px]">보기 6개(정답 포함, 쉼표로)<input className="input mt-1 w-full" value={f.options} onChange={(e) => setF({ ...f, options: e.target.value })} /></label>
          <label className="block text-[14px]">짧은 이야기<textarea className="input mt-1 min-h-20 w-full" maxLength={300} value={f.story} onChange={(e) => setF({ ...f, story: e.target.value })} /></label>
          <label className="block text-[14px]">난이도(1~5)<input className="input mt-1 w-24" type="number" min={1} max={5} value={f.difficulty} onChange={(e) => setF({ ...f, difficulty: Number(e.target.value) })} /></label>
          <div className="flex gap-2"><Button type="submit" variant="dark" busy={busy}>저장</Button><Button variant="outline" type="button" onClick={() => setEdit(false)}>그만두기</Button></div>
        </form>
      ) : (
        <div className="space-y-2 text-[15px]">
          <p><b>재료</b> {z.clues.join(" → ")}</p>
          <p><b>보기</b> {z.options.join(" · ")}</p>
          <p>{z.story}</p>
          {z.recipeSlug ? (
            <p className="text-[14px] text-muted">레시피: <a className="underline" target="_blank" rel="noreferrer" href={`${WEB_URL.replace(/\/$/, "")}/recipes/${z.recipeSlug}`}>{z.recipeTitle}</a> · {z.sourceName} · {z.license}<br />실제 재료: {z.recipeIngredients.join(", ")}</p>
          ) : <Notice tone="danger">정답 레시피가 공개 상태가 아니라서 나가지 않아요.</Notice>}
          <div className="flex flex-wrap gap-2 pt-1">
            {!used && <Button variant="outline" onClick={() => setEdit(true)}>고치기</Button>}
            {z.status !== "APPROVED" && <Button variant="dark" busy={busy} onClick={() => run(() => api.master.approvePuzzle(z.id), "확인했어요. 이제 나갈 수 있어요.")}>확인하고 내보내기</Button>}
            {z.status !== "HIDDEN" && <Button variant="outline" busy={busy} onClick={() => run(() => api.master.hidePuzzle(z.id), "숨겼어요. 이미 정해진 날짜에는 그대로 나가요.")}>숨기기</Button>}
          </div>
        </div>
      )}
    </Card>
  );
}

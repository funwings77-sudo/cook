"use client";
import { useEffect, useState } from "react";
import type { RecipeCard, RecipeDetail } from "@sotdam/shared";
import { Async, Badge, Button, Card, Empty, Notice, PageHeader, Stat } from "@/components/ui";
import { api, errorMessage, WEB_URL } from "@/lib/api";
import { num } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";

const recipeHref = (slug: string) => `${WEB_URL.replace(/\/$/, "")}/recipes/${slug}`;
const isAi = (url?: string | null) => !!url && url.endsWith("#ai");
const JOB: Record<string, string> = { recipe: "레시피 하나", all: "모든 레시피", nightly: "새벽 자동" };

/**
 * AI 조리 단계 그림: 사진 없는 단계마다 '그 단계를 하는 모습' 을 그려 요리 화면에 보여 준다.
 * 모든 레시피를 한 번에(별점 많은 순 · 최대 장수까지) 또는 레시피 하나씩 만들고, 진행을 보고, 멈출 수 있다.
 */
export default function StepImagesPage() {
  const status = useLoad(() => api.master.stepImages(), []);
  useEffect(() => {
    if (!status.data?.running) return;
    const id = setInterval(status.reload, 5000);
    return () => clearInterval(id);
  }, [status.data?.running, status.reload]);

  return (
    <>
      <PageHeader
        title="AI 단계 그림"
        desc="단계 사진이 없으면 요리 화면에 완성 사진만 보였어요. 단계 설명과 완성 사진을 참고해 단계마다 '지금 하는 모습' 그림을 만들어요. 크리에이터가 올린 사진은 그대로 둬요."
        actions={<Button variant="outline" size="lg" onClick={status.reload} busy={status.loading && !!status.data}>새로고침</Button>}
      />
      <div className="space-y-4">
        <Async state={status} rows={2}>
          {(s) => (
            <>
              {!s.enabled && (
                <Notice tone="info" title="그림 AI 가 꺼져 있어요">
                  운영 서버 설정(/srv/sotdam-shared/.env)에 <code>GEMINI_API_KEY</code> 를 넣고 서버를 다시 켜면 켜져요.
                  새벽 자동 만들기는 <code>SOTDAM_STEP_IMAGE_DAILY_LIMIT</code>(하루 그림 수)를 1 이상으로 정해야 돌아요.
                </Notice>
              )}
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <Stat label="상태" value={s.running ? "만드는 중" : s.enabled ? "켜짐" : "꺼짐"} sub={s.model} tone={s.enabled ? "olive" : undefined} />
                <Stat label="오늘 만든 그림" value={num(s.today)} sub={s.dailyLimit > 0 ? `새벽 한도 ${num(s.dailyLimit)}` : "새벽 자동 만들기 꺼짐"} />
                <Stat label="성공" value={num(s.made)} sub="서버를 켠 뒤로" />
                <Stat label="실패" value={num(s.failed)} sub="서버를 켠 뒤로" />
              </div>
              {s.lastError && <Notice tone="danger" title="마지막 오류">{s.lastError}</Notice>}
              <AllRecipes s={s} onChanged={status.reload} />
              <RecipePicker enabled={s.enabled} running={s.running} onStarted={status.reload} />
            </>
          )}
        </Async>
      </div>
    </>
  );
}

function AllRecipes({ s, onChanged }: { s: import("@sotdam/shared").StepImageStatus; onChanged: () => void }) {
  const [max, setMax] = useState(1000);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "danger"; text: string } | null>(null);

  async function run(fn: () => Promise<unknown>, ok: string) {
    setBusy(true); setMsg(null);
    try { await fn(); setMsg({ tone: "ok", text: ok }); onChanged(); }
    catch (err) { setMsg({ tone: "danger", text: errorMessage(err) }); }
    finally { setBusy(false); }
  }

  return (
    <Card title="모든 레시피 만들기" desc="별점 많은 레시피부터 사진 없는 단계를 한 장씩 만들어요. 이미 그림이 있는 단계는 건너뛰어서, 멈췄다 다시 눌러도 이어서 만들어요. 그림 한 장마다 사용료가 들어요.">
      {s.running ? (
        <div className="space-y-3">
          <p className="text-[15px]">
            <b>{JOB[s.job ?? ""] ?? "작업"}</b> 만드는 중 — {num(s.jobMade)} / {num(s.jobMax)}장 · 레시피 {num(s.jobRecipes)}개
            {s.current && <span className="text-muted"> · 지금: {s.current}</span>}
          </p>
          <div className="h-2 overflow-hidden rounded-full bg-stone">
            <div className="h-full bg-saffron transition-all" style={{ width: `${Math.min(100, (s.jobMade / Math.max(1, s.jobMax)) * 100)}%` }} />
          </div>
          <Button variant="outline" onClick={() => run(() => api.master.stopStepImages(), "멈추는 중이에요. 지금 만드는 한 장까지만 만들어요.")} busy={busy}>멈추기</Button>
        </div>
      ) : (
        <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); run(() => api.master.makeAllStepImages(max), "시작했어요. 한 장에 10~30초쯤 걸려요."); }}>
          <label className="text-[14px] text-muted" htmlFor="max">이번에 만들 최대</label>
          <input id="max" className="input w-32" type="number" min={1} step={100} value={max} onChange={(e) => setMax(Math.max(1, Number(e.target.value) || 1))} />
          <span className="text-[14px] text-muted">장</span>
          <Button type="submit" variant="dark" size="lg" busy={busy} disabled={!s.enabled}>모든 레시피 만들기</Button>
        </form>
      )}
      {msg && <div className="mt-3"><Notice tone={msg.tone}>{msg.text}</Notice></div>}
    </Card>
  );
}

function RecipePicker({ enabled, running, onStarted }: { enabled: boolean; running: boolean; onStarted: () => void }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<RecipeCard[] | null>(null);
  const [picked, setPicked] = useState<RecipeDetail | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "danger"; text: string } | null>(null);

  async function search(e?: React.FormEvent) {
    e?.preventDefault();
    if (!q.trim()) return;
    setMsg(null);
    try { setResults((await api.recipes.list({ q: q.trim(), size: 10 })).items); }
    catch (err) { setMsg({ tone: "danger", text: errorMessage(err) }); }
  }
  async function pick(slug: string) {
    setMsg(null);
    try { setPicked(await api.recipes.get(slug)); }
    catch (err) { setMsg({ tone: "danger", text: errorMessage(err) }); }
  }
  async function make() {
    if (!picked) return;
    setBusy(true); setMsg(null);
    try {
      await api.master.makeStepImages(picked.id);
      setMsg({ tone: "ok", text: "만들기 시작했어요. 끝나면 '단계 다시 보기'를 눌러 확인해요." });
      onStarted();
    } catch (err) { setMsg({ tone: "danger", text: errorMessage(err) }); }
    finally { setBusy(false); }
  }

  const missing = picked ? picked.steps.filter((s) => !s.imageUrl).length : 0;
  return (
    <Card title="레시피 골라 바로 만들기" desc="사진 없는 단계만 만들어요. 만든 그림을 확인해 볼 때 써요.">
      <form onSubmit={search} className="flex gap-2">
        <input className="input flex-1" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="레시피 이름 (예: 된장찌개)" aria-label="레시피 검색" />
        <Button type="submit" variant="dark" size="lg">찾기</Button>
      </form>
      {msg && <div className="mt-3"><Notice tone={msg.tone}>{msg.text}</Notice></div>}
      {results && (
        results.length === 0 ? <div className="mt-3"><Empty title="찾은 레시피가 없어요" /></div> : (
          <ul className="mt-3 divide-y divide-line rounded-[14px] border border-line">
            {results.map((r) => (
              <li key={r.id}>
                <button type="button" onClick={() => pick(r.slug)} className={`flex min-h-12 w-full items-center justify-between gap-3 px-4 text-left text-[15px] hover:bg-stone ${picked?.id === r.id ? "bg-stone font-bold" : ""}`}>
                  <span className="truncate">{r.title}</span>
                  <span className="shrink-0 text-[13px] text-muted">{r.country} · {r.minutes}분</span>
                </button>
              </li>
            ))}
          </ul>
        )
      )}
      {picked && (
        <div className="mt-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[15px] font-bold">
              <a href={recipeHref(picked.slug)} target="_blank" rel="noreferrer" className="underline">{picked.title}</a>
              <span className="ml-2 text-[13px] font-normal text-muted">단계 {picked.steps.length}개 · 사진 없는 단계 {missing}개</span>
            </p>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => pick(picked.slug)}>단계 다시 보기</Button>
              <Button variant="dark" onClick={make} busy={busy} disabled={!enabled || running || missing === 0}>
                {running ? "다른 그림을 만드는 중" : missing === 0 ? "모두 사진 있음" : `그림 ${missing}장 만들기`}
              </Button>
            </div>
          </div>
          <ol className="space-y-2">
            {picked.steps.map((s) => (
              <li key={s.order} className="flex items-start gap-3 rounded-[14px] border border-line p-3">
                <span className="w-6 shrink-0 text-[14px] font-bold tabular-nums">{s.order}</span>
                {s.imageUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={s.imageUrl} alt="" className="h-14 w-24 shrink-0 rounded-[10px] object-cover" loading="lazy" />
                )}
                <span className="flex-1 text-[14px]">{s.text}</span>
                {s.imageUrl ? <Badge tone={isAi(s.imageUrl) ? "saffron" : "olive"}>{isAi(s.imageUrl) ? "AI 그림" : "크리에이터 사진"}</Badge> : <Badge>사진 없음</Badge>}
              </li>
            ))}
          </ol>
        </div>
      )}
    </Card>
  );
}

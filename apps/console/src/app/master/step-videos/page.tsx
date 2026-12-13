"use client";
import { useEffect, useState } from "react";
import type { RecipeCard, RecipeDetail } from "@sotdam/shared";
import { Async, Badge, Button, Card, Empty, Notice, PageHeader, Stat } from "@/components/ui";
import { api, errorMessage, WEB_URL } from "@/lib/api";
import { num } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";

const recipeHref = (slug: string) => `${WEB_URL.replace(/\/$/, "")}/recipes/${slug}`;

/**
 * AI 조리 단계 영상: 켜짐 상태 · 오늘 만든 수 · 하루 한도를 보고, 레시피를 골라 영상 없는 단계를 바로 만든다.
 * 만든 영상은 요리 화면 · 숏폼에서 'AI로 만든 영상' 표시와 함께 반복 재생된다.
 */
export default function StepVideosPage() {
  const status = useLoad(() => api.master.stepVideos(), []);
  // 만드는 중이면 5초마다 상태를 다시 본다
  useEffect(() => {
    if (!status.data?.running) return;
    const id = setInterval(status.reload, 5000);
    return () => clearInterval(id);
  }, [status.data?.running, status.reload]);

  return (
    <>
      <PageHeader
        title="AI 단계 영상"
        desc="단계 사진과 설명으로 6초짜리 조리 영상을 만들어 요리 화면에서 반복 재생해요. 얼굴 · 글자 · 상표 없이 손과 음식만 나오게 해요."
        actions={<Button variant="outline" size="lg" onClick={status.reload} busy={status.loading && !!status.data}>새로고침</Button>}
      />
      <div className="space-y-4">
        <Async state={status} rows={2}>
          {(s) => (
            <>
              {!s.enabled && (
                <Notice tone="info" title="영상 AI 가 꺼져 있어요">
                  운영 서버 설정(/srv/sotdam-shared/.env)에 <code>GEMINI_API_KEY</code> 를 넣고 서버를 다시 켜면 켜져요.
                  새벽 자동 만들기는 <code>SOTDAM_VIDEO_DAILY_LIMIT</code>(하루 단계 영상 수)를 1 이상으로 정해야 돌아요.
                </Notice>
              )}
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <Stat label="상태" value={s.running ? "만드는 중" : s.enabled ? "켜짐" : "꺼짐"} sub={s.model} tone={s.enabled ? "olive" : undefined} />
                <Stat label="오늘 만든 영상" value={num(s.today)} sub={s.dailyLimit > 0 ? `하루 한도 ${num(s.dailyLimit)}` : "새벽 자동 만들기 꺼짐"} />
                <Stat label="이번 실행 성공" value={num(s.made)} sub="서버를 켠 뒤로" />
                <Stat label="이번 실행 실패" value={num(s.failed)} sub="서버를 켠 뒤로" />
              </div>
              {s.lastError && <Notice tone="danger" title="마지막 오류">{s.lastError}</Notice>}
              <Card title="새벽 자동 만들기" desc="매일 새벽 3시 10분, 하루 한도 안에서 별점 많은 레시피부터 영상 없는 단계를 만들어요. 영상 길이(초)만큼 사용료가 들어요." >
                <p className="text-[14px] text-muted">
                  {s.dailyLimit > 0 ? `켜짐 — 하루 ${num(s.dailyLimit)}개까지(오늘 ${num(s.today)}개 만듦)` : "꺼짐 — SOTDAM_VIDEO_DAILY_LIMIT 를 1 이상으로 정하면 켜져요."}
                </p>
              </Card>
              <RecipePicker enabled={s.enabled} running={s.running} onStarted={status.reload} />
            </>
          )}
        </Async>
      </div>
    </>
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
      await api.master.makeStepVideos(picked.id);
      setMsg({ tone: "ok", text: "만들기 시작했어요. 단계마다 1~몇 분 걸려요. 끝나면 '단계 다시 보기'를 눌러 확인해요." });
      onStarted();
    } catch (err) { setMsg({ tone: "danger", text: errorMessage(err) }); }
    finally { setBusy(false); }
  }

  const missing = picked ? picked.steps.filter((s) => !s.loopVideoUrl).length : 0;
  return (
    <Card title="레시피 골라 바로 만들기" desc="영상이 없는 단계만 만들어요. 이미 있는 영상(크리에이터 영상 포함)은 그대로 둬요.">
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
              <span className="ml-2 text-[13px] font-normal text-muted">단계 {picked.steps.length}개 · 영상 없는 단계 {missing}개</span>
            </p>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => pick(picked.slug)}>단계 다시 보기</Button>
              <Button variant="dark" onClick={make} busy={busy} disabled={!enabled || running || missing === 0}>
                {running ? "다른 영상을 만드는 중" : missing === 0 ? "모두 영상 있음" : `영상 ${missing}개 만들기`}
              </Button>
            </div>
          </div>
          <ol className="space-y-2">
            {picked.steps.map((s) => (
              <li key={s.order} className="flex items-start gap-3 rounded-[14px] border border-line p-3">
                <span className="w-6 shrink-0 text-[14px] font-bold tabular-nums">{s.order}</span>
                <span className="flex-1 text-[14px]">{s.text}</span>
                {s.loopVideoUrl ? (
                  <a href={s.loopVideoUrl.replace(/#ai$/, "")} target="_blank" rel="noreferrer" className="shrink-0">
                    <Badge tone={s.loopVideoUrl.endsWith("#ai") ? "saffron" : "olive"}>{s.loopVideoUrl.endsWith("#ai") ? "AI 영상" : "크리에이터 영상"}</Badge>
                  </a>
                ) : <Badge>영상 없음</Badge>}
              </li>
            ))}
          </ol>
        </div>
      )}
    </Card>
  );
}

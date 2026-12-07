"use client";
import { useState } from "react";
import type { PublicImportStatus, RecipeDetail } from "@sotdam/shared";
import { Async, Badge, Button, Card, Empty, Notice, PageHeader, Stat, TableWrap } from "@/components/ui";
import { api, errorMessage, WEB_URL } from "@/lib/api";
import { dateTimeLabel, num } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";

const kindLabel: Record<PublicImportStatus["sources"][number]["kind"], string> = { PUBLIC_DATA: "공공데이터", PUBLIC_DOMAIN: "퍼블릭 도메인", OPEN_LICENSE: "자유 라이선스(CC BY-SA)", SOTDAM: "솥담 작성" };

/** 건너뛴·실패 이유를 쉬운 말로. 모르는 코드는 그대로 보여 준다. */
const reasonLabel: Record<string, string> = {
  DISTILLATION: "증류(만들 수 없음)",
  NO_TRANSLATION: "번역 없음",
  TRANSLATOR_SKIP: "번역에서 뺌",
  NO_STEPS: "단계 없음",
  NO_INGREDIENTS: "재료 없음",
  SAFETY: "안전 규칙",
  DUPLICATE: "중복",
};
const reason = (r: string) => reasonLabel[r] ?? r;
const recipeHref = (id: number | string) => `${WEB_URL.replace(/\/$/, "")}/recipes/${id}`;
const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);

export default function PublicRecipesPage() {
  const status = useLoad(() => api.master.publicImport(), []);
  return (
    <>
      <PageHeader
        title="공개 레시피"
        desc="식약처 공공데이터와 퍼블릭 도메인 레시피를 가져온 현황이에요. 사전에 없는 재료는 자동으로 넣지 않고 '새 재료 후보'로 모아 둬요."
        actions={<Button variant="outline" size="lg" onClick={status.reload} busy={status.loading && !!status.data}>새로고침</Button>}
      />
      <div className="space-y-4">
        <HideBox />
        <Async state={status} rows={6}>
          {(d) => <StatusView d={d} />}
        </Async>
      </div>
    </>
  );
}

function StatusView({ d }: { d: PublicImportStatus }) {
  const run = d.lastRun;
  const totalPublished = d.sources.reduce((a, s) => a + s.published, 0);
  const totalHidden = d.sources.reduce((a, s) => a + s.hidden, 0);
  return (
    <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="공개 중" value={num(totalPublished)} sub={`출처 ${d.sources.length}곳`} tone="olive" />
        <Stat label="숨김" value={num(totalHidden)} />
        <Stat label="중복으로 뺀 것" value={num(d.dropped.length)} />
        <Stat label="새 재료 후보" value={num(d.candidateTotal)} sub="자동 추가 안 함" />
      </div>

      <Card title="마지막 가져오기" desc="서버가 시작할 때 설정이 켜져 있으면 돌아요. 출처 id로 한 번만 넣고, 바뀐 것만 고쳐요.">
        {!run ? (
          <Empty title="아직 가져오기를 돌린 적이 없어요" desc="서버 설정 sotdam.import.public-recipes 가 켜져 있는지 확인해 주세요." />
        ) : (
          <div className="space-y-3">
            <p className="text-[14px] text-muted">
              {dateTimeLabel(run.startedAt)} 시작 · {dateTimeLabel(run.finishedAt)} 끝 · {(run.durationMs / 1000).toFixed(1)}초
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              <Mini label="새로 넣음" value={run.created} />
              <Mini label="고침" value={run.updated} />
              <Mini label="그대로" value={run.unchanged} />
              <Mini label="숨김(파일에서 빠짐)" value={run.removed} />
              <Mini label="실패" value={run.failed} warn={run.failed > 0} />
            </div>
            {run.failures.length > 0 ? (
              <details className="rounded-[14px] border border-line" open={run.failures.length <= 10}>
                <summary className="flex min-h-12 cursor-pointer items-center px-4 text-[14px] font-bold">실패 {num(run.failures.length)}건</summary>
                <IdReasonTable rows={run.failures} />
              </details>
            ) : <Notice tone="ok">실패한 레시피가 없어요.</Notice>}
          </div>
        )}
      </Card>

      <Card title="출처별 수" pad={false}>
        {d.sources.length === 0 ? <div className="p-4"><Empty title="가져온 출처가 없어요" /></div> : (
          <TableWrap>
            <table className="tbl">
              <thead>
                <tr>
                  <th>출처</th><th className="text-right">원본</th><th className="text-right">남김</th><th className="text-right">중복 제외</th>
                  <th>건너뜀</th><th className="text-right">DB</th><th className="text-right">공개</th><th className="text-right">숨김</th>
                </tr>
              </thead>
              <tbody>
                {d.sources.map((s) => (
                  <tr key={s.key}>
                    <td className="min-w-56">
                      <a href={s.url} target="_blank" rel="noreferrer" className="font-semibold text-ink underline-offset-2 hover:underline">{s.name}</a>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[12px] text-muted">
                        <Badge tone={s.kind === "PUBLIC_DATA" ? "sage" : "saffron"}>{kindLabel[s.kind]}</Badge>
                        <span>{s.license}</span>
                      </div>
                    </td>
                    <td className="text-right tabular-nums">{num(s.input)}</td>
                    <td className="text-right font-bold tabular-nums">{num(s.kept)}</td>
                    <td className="text-right tabular-nums">{num(s.droppedDuplicates)}</td>
                    <td className="text-[13px]">
                      {sum(s.skipped) === 0 ? <span className="text-muted">없음</span> : (
                        <span>
                          <b className="tabular-nums">{num(sum(s.skipped))}</b>
                          <span className="text-muted"> · {Object.entries(s.skipped).filter(([, n]) => n > 0).map(([k, n]) => `${reason(k)} ${n}`).join(", ")}</span>
                        </span>
                      )}
                    </td>
                    <td className="text-right tabular-nums">{num(s.inDb)}</td>
                    <td className="text-right tabular-nums">{num(s.published)}</td>
                    <td className="text-right tabular-nums">{num(s.hidden)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        )}
      </Card>

      <Card
        title={`새 재료 후보 상위 ${Math.min(100, d.candidates.length)}개`}
        desc={`모두 ${num(d.candidateTotal)}개 · 재료 사전에 없는 이름이에요. 넣을지 사람이 정해요(재료 사전 화면에서 추가).`}
        pad={false}
      >
        {d.candidates.length === 0 ? <div className="p-4"><Empty title="새 재료 후보가 없어요" desc="모든 재료 이름이 사전과 맞았어요." /></div> : (
          <TableWrap>
            <table className="tbl">
              <thead><tr><th>이름</th><th className="text-right">레시피 수</th><th>예시 레시피</th><th>상태</th></tr></thead>
              <tbody>
                {d.candidates.slice(0, 100).map((c) => (
                  <tr key={c.name}>
                    <td className="font-semibold">{c.name}</td>
                    <td className="text-right tabular-nums">{num(c.count)}</td>
                    <td>
                      <div className="flex flex-wrap gap-1">
                        {c.sampleRecipeIds.length === 0 ? <span className="text-muted">–</span> : c.sampleRecipeIds.map((id) => (
                          <a key={id} href={recipeHref(id)} target="_blank" rel="noreferrer"
                            className="inline-flex min-h-9 items-center rounded-full border border-line px-3 text-[13px] font-semibold tabular-nums hover:bg-stone"
                            aria-label={`레시피 ${id} 사용자 화면에서 보기`}>#{id} ↗</a>
                        ))}
                      </div>
                    </td>
                    <td>{c.nowMatched ? <Badge tone="sage">지금은 사전과 맞음</Badge> : <Badge>사전에 없음</Badge>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        )}
      </Card>

      {(d.dropped.length > 0 || d.skipped.length > 0) && (
        <Card title="변환에서 뺀 것" desc="중복(남긴 쪽 id와 함께)과 건너뛴 레시피예요.">
          <div className="space-y-2">
            {d.dropped.length > 0 && (
              <details className="rounded-[14px] border border-line">
                <summary className="flex min-h-12 cursor-pointer items-center px-4 text-[14px] font-bold">중복으로 뺀 것 {num(d.dropped.length)}건</summary>
                <TableWrap>
                  <table className="tbl">
                    <thead><tr><th>뺀 id</th><th>제목</th><th>남긴 id</th></tr></thead>
                    <tbody>
                      {d.dropped.map((x) => (
                        <tr key={x.id}><td className="font-mono text-[13px]">{x.id}</td><td>{x.title}</td><td className="font-mono text-[13px]">{x.keptId}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </TableWrap>
              </details>
            )}
            {d.skipped.length > 0 && (
              <details className="rounded-[14px] border border-line">
                <summary className="flex min-h-12 cursor-pointer items-center px-4 text-[14px] font-bold">건너뛴 것 {num(d.skipped.length)}건</summary>
                <IdReasonTable rows={d.skipped} />
              </details>
            )}
          </div>
        </Card>
      )}
    </>
  );
}

function Mini({ label, value, warn }: { label: string; value: number; warn?: boolean }) {
  return (
    <div className={`rounded-[14px] border px-3 py-2 ${warn ? "border-tomato/40 bg-tomato-soft" : "border-line bg-white"}`}>
      <div className="text-[12px] font-semibold text-muted">{label}</div>
      <div className="text-[18px] font-extrabold tabular-nums">{num(value)}</div>
    </div>
  );
}

function IdReasonTable({ rows }: { rows: { id: string; reason: string }[] }) {
  return (
    <TableWrap>
      <table className="tbl">
        <thead><tr><th>출처 id</th><th>이유</th></tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={`${r.id}-${i}`}><td className="font-mono text-[13px]">{r.id}</td><td>{reason(r.reason)}</td></tr>
          ))}
        </tbody>
      </table>
    </TableWrap>
  );
}

/** 레시피 숨기기/다시 보이기: id로 찾아 확인하고 누른다. 숨긴 공개 레시피는 다시 가져와도 숨긴 채로 둔다. */
function HideBox() {
  const [idText, setIdText] = useState("");
  const [found, setFound] = useState<RecipeDetail | null>(null);
  const [lookupError, setLookupError] = useState<string>();
  const [looking, setLooking] = useState(false);
  const [busy, setBusy] = useState<"hide" | "unhide">();
  const [msg, setMsg] = useState<{ tone: "ok" | "danger"; text: string }>();
  const id = Number(idText.trim().replace(/^#/, ""));
  const validId = Number.isInteger(id) && id > 0;

  async function lookup(e: React.FormEvent) {
    e.preventDefault();
    if (!validId) { setLookupError("레시피 번호(숫자)를 넣어 주세요."); return; }
    setLooking(true); setLookupError(undefined); setFound(null); setMsg(undefined);
    try { setFound(await api.recipes.get(id)); }
    catch (err) { setLookupError(`${errorMessage(err)} 숨긴 레시피는 찾을 수 없을 수 있어요. 번호가 맞으면 아래 버튼을 그대로 눌러도 돼요.`); }
    finally { setLooking(false); }
  }

  async function act(kind: "hide" | "unhide") {
    if (!validId) return;
    setBusy(kind); setMsg(undefined);
    try {
      if (kind === "hide") await api.master.hideRecipe(id); else await api.master.unhideRecipe(id);
      setMsg({ tone: "ok", text: kind === "hide" ? `레시피 #${id}을(를) 숨겼어요. 사용자 화면과 검색에서 빠져요.` : `레시피 #${id}을(를) 다시 보이게 했어요.` });
    } catch (err) { setMsg({ tone: "danger", text: errorMessage(err) }); }
    finally { setBusy(undefined); }
  }

  return (
    <Card title="레시피 숨기기·다시 보이기" desc="공개 레시피와 크리에이터 레시피 모두 쓸 수 있어요. 숨긴 공개 레시피는 다시 가져와도 숨긴 채로 둬요.">
      <form onSubmit={lookup} className="flex flex-wrap items-end gap-2">
        <div className="min-w-48 flex-1">
          <label className="label" htmlFor="hide-id">레시피 번호</label>
          <input id="hide-id" className="input min-h-12" inputMode="numeric" placeholder="예: 1234" value={idText}
            onChange={(e) => { setIdText(e.target.value); setFound(null); setLookupError(undefined); setMsg(undefined); }} />
        </div>
        <Button type="submit" variant="dark" size="lg" busy={looking} disabled={!idText.trim()}>찾기</Button>
      </form>
      {lookupError && <p className="mt-2 text-[13px] text-muted" role="status">{lookupError}</p>}
      {found && (
        <div className="mt-3 flex flex-wrap items-center gap-3 rounded-[14px] border border-line p-3">
          {found.coverUrl && <img src={found.coverUrl} alt="" className="h-14 w-20 rounded-[10px] object-cover" />}
          <div className="min-w-0 flex-1">
            <p className="font-bold">{found.title} <span className="font-normal text-muted">#{found.id}</span></p>
            <p className="text-[13px] text-muted">
              {found.source ? `공개 레시피 · ${found.source.name}` : `크리에이터 · ${found.creator.displayName}`}
              {" · "}<a href={recipeHref(found.slug)} target="_blank" rel="noreferrer" className="underline">사용자 화면 ↗</a>
            </p>
          </div>
        </div>
      )}
      {validId && (found || lookupError) && (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button variant="danger" size="lg" busy={busy === "hide"} disabled={!!busy} onClick={() => act("hide")}>숨기기</Button>
          <Button variant="outline" size="lg" busy={busy === "unhide"} disabled={!!busy} onClick={() => act("unhide")}>다시 보이기</Button>
        </div>
      )}
      {msg && <div className="mt-3"><Notice tone={msg.tone}>{msg.text}</Notice></div>}
    </Card>
  );
}

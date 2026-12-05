"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { MagazineInput, RecipeCard } from "@sotdam/shared";
import { api, errorMessage, fieldErrors, WEB_URL } from "@/lib/api";
import { thisMonth } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";
import { Badge, Button, Card, ConfirmDialog, Field, Notice, Toggle } from "./ui";
import { FileUpload } from "./upload";

type Section = { heading: string; body: string; recipeIds: number[]; guideSlugs: string[] };
const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,78}[a-z0-9]$/;
const emptySection = (): Section => ({ heading: "", body: "", recipeIds: [], guideSlugs: [] });

/** 매거진 호 작성·수정. initial이 없으면 새 호. */
export function MagazineEditor({ initial }: { initial?: MagazineInput }) {
  const router = useRouter();
  const isNew = !initial;
  const [slug, setSlug] = useState(initial?.slug ?? "");
  const [title, setTitle] = useState(initial?.title ?? "");
  const [month, setMonth] = useState(initial?.month ?? thisMonth());
  const [coverUrl, setCoverUrl] = useState(initial?.coverUrl ?? "");
  const [coverUploadId, setCoverUploadId] = useState<string>();
  const [intro, setIntro] = useState(initial?.intro ?? "");
  const [published, setPublished] = useState(initial?.published ?? false);
  const [sections, setSections] = useState<Section[]>(initial?.sections?.length ? initial.sections.map((s) => ({ ...s })) : [emptySection()]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [fe, setFe] = useState<Record<string, string>>({});
  const [ok, setOk] = useState<string>();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteErr, setDeleteErr] = useState<string>();
  const [titles, setTitles] = useState<Record<number, string>>({});
  const guides = useLoad(() => api.master.guides(), []);

  // 이미 들어 있는 레시피 번호의 제목을 채운다(공개 레시피만 조회됨).
  useEffect(() => {
    const ids = Array.from(new Set(sections.flatMap((s) => s.recipeIds))).filter((id) => !(id in titles));
    if (ids.length === 0) return;
    let alive = true;
    Promise.all(ids.map((id) => api.recipes.get(id).then((r) => [id, r.title] as const).catch(() => [id, ""] as const))).then((rows) => {
      if (alive) setTitles((t) => ({ ...t, ...Object.fromEntries(rows) }));
    });
    return () => { alive = false; };
  }, [sections, titles]);

  const updSection = (i: number, patch: Partial<Section>) => setSections((arr) => arr.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const move = (i: number, d: number) => setSections((arr) => {
    const j = i + d;
    if (j < 0 || j >= arr.length) return arr;
    const c = [...arr]; [c[i], c[j]] = [c[j], c[i]]; return c;
  });

  async function save() {
    setError(undefined); setFe({}); setOk(undefined);
    const s = slug.trim();
    if (!SLUG_RE.test(s) || s === "new") { setError("주소 이름은 영문 소문자·숫자·- 3~80자예요. (new는 쓸 수 없어요)"); return; }
    if (!title.trim() || !intro.trim()) { setError("제목과 소개를 입력해 주세요."); return; }
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) { setError("발행 월을 골라 주세요."); return; }
    if (sections.length === 0 || sections.length > 20) { setError("섹션은 1~20개예요."); return; }
    if (sections.some((x) => !x.heading.trim() || !x.body.trim())) { setError("모든 섹션에 제목과 본문을 써 주세요."); return; }
    setBusy(true);
    try {
      await api.master.saveMagazine({
        slug: s, title: title.trim(), month, coverUploadId, intro: intro.trim(), published,
        sections: sections.map((x) => ({ heading: x.heading.trim(), body: x.body.trim(), recipeIds: x.recipeIds, guideSlugs: x.guideSlugs })),
      });
      setCoverUploadId(undefined);
      if (isNew) router.replace(`/master/magazine/${s}`);
      else setOk(published ? "저장했어요. 공개 중이에요." : "저장했어요. 아직 공개 전이에요.");
    } catch (e) { setError(errorMessage(e)); setFe(fieldErrors(e)); }
    finally { setBusy(false); }
  }

  async function remove() {
    if (!initial) return;
    setBusy(true); setDeleteErr(undefined);
    try { await api.master.deleteMagazine(initial.slug); router.replace("/master/magazine"); }
    catch (e) { setDeleteErr(errorMessage(e)); setBusy(false); }
  }

  return (
    <div className="space-y-4">
      <Card title="기본 정보" actions={!isNew && <a className="inline-flex min-h-12 items-center text-[13px] font-semibold text-olive underline-offset-2 hover:underline" href={`${WEB_URL}/magazine/${initial!.slug}`} target="_blank" rel="noreferrer">사용자 화면 ↗</a>}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="주소 이름(slug)" error={fe.slug} help={isNew ? "영문 소문자·숫자·- 3~80자. 예: 2026-12-winter-jang — 저장 뒤에는 바꿀 수 없어요." : "주소 이름은 바꿀 수 없어요."}>
            <input className="input" value={slug} disabled={!isNew} onChange={(e) => setSlug(e.target.value.toLowerCase())} />
          </Field>
          <Field label="발행 월" error={fe.month}><input className="input" type="month" value={month} onChange={(e) => setMonth(e.target.value)} /></Field>
          <Field label="제목" className="sm:col-span-2" error={fe.title}><input className="input" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="예: 겨울, 장 담그는 달" /></Field>
          <Field label="소개" className="sm:col-span-2" error={fe.intro} help="무료 회원도 보는 첫 문단이에요.">
            <textarea className="input min-h-20" maxLength={1000} value={intro} onChange={(e) => setIntro(e.target.value)} />
          </Field>
          <Field label="표지 사진" className="sm:col-span-2">
            <FileUpload purpose="MAGAZINE" label="표지 사진" allowUrl={false} value={coverUrl} onChange={(url, up) => { setCoverUrl(url); setCoverUploadId(up?.id); }} />
          </Field>
          <div className="sm:col-span-2">
            <Toggle checked={published} onChange={setPublished} label="공개" desc="처음 공개할 때 유료 구독자에게 '이달의 매거진' 알림이 가요. 무료 회원은 첫 섹션만 봐요." />
          </div>
        </div>
      </Card>

      {sections.map((s, i) => (
        <Card key={i} title={`섹션 ${i + 1}${i === 0 ? " · 무료 공개" : ""}`} actions={
          <div className="flex gap-1">
            <Button type="button" variant="ghost" className="min-h-12" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`섹션 ${i + 1} 위로`}>↑</Button>
            <Button type="button" variant="ghost" className="min-h-12" disabled={i === sections.length - 1} onClick={() => move(i, 1)} aria-label={`섹션 ${i + 1} 아래로`}>↓</Button>
            <Button type="button" variant="outline" className="min-h-12" disabled={sections.length <= 1} onClick={() => setSections((arr) => arr.filter((_, j) => j !== i))}>빼기</Button>
          </div>
        }>
          <div className="space-y-3">
            <Field label="섹션 제목"><input className="input" maxLength={120} value={s.heading} onChange={(e) => updSection(i, { heading: e.target.value })} /></Field>
            <Field label="본문" help="문단은 빈 줄로 나눠요. 8,000자까지.">
              <textarea className="input min-h-32" maxLength={8000} value={s.body} onChange={(e) => updSection(i, { body: e.target.value })} />
            </Field>
            <RecipeIdsPicker ids={s.recipeIds} titles={titles}
              onAdd={(r) => { setTitles((t) => ({ ...t, [r.id]: r.title })); updSection(i, { recipeIds: [...s.recipeIds, r.id] }); }}
              onRemove={(id) => updSection(i, { recipeIds: s.recipeIds.filter((x) => x !== id) })} />
            <Field label={`가이드(${s.guideSlugs.length}/12)`} help={guides.error ? "가이드 목록을 불러오지 못했어요." : undefined}>
              <div className="space-y-2">
                {s.guideSlugs.length > 0 && (
                  <ul className="flex flex-wrap gap-1.5">
                    {s.guideSlugs.map((g) => (
                      <li key={g}><button type="button" className="inline-flex min-h-12 items-center gap-1 rounded-full border border-line bg-white px-3 text-[13px] font-semibold hover:bg-stone"
                        onClick={() => updSection(i, { guideSlugs: s.guideSlugs.filter((x) => x !== g) })} aria-label={`${g} 빼기`}>
                        {guides.data?.find((x) => x.slug === g)?.title ?? g} <span aria-hidden>✕</span>
                      </button></li>
                    ))}
                  </ul>
                )}
                <select className="input" value="" disabled={s.guideSlugs.length >= 12} onChange={(e) => { if (e.target.value) updSection(i, { guideSlugs: [...s.guideSlugs, e.target.value] }); }}>
                  <option value="">가이드 더하기…</option>
                  {(guides.data ?? []).filter((g) => !s.guideSlugs.includes(g.slug)).map((g) => <option key={g.slug} value={g.slug}>{g.title} ({g.slug})</option>)}
                </select>
              </div>
            </Field>
          </div>
        </Card>
      ))}
      <Button type="button" variant="outline" size="lg" disabled={sections.length >= 20} onClick={() => setSections((arr) => [...arr, emptySection()])}>+ 섹션 더하기</Button>

      {error && <Notice tone="neutral">{error}</Notice>}
      {ok && <Notice tone="ok">{ok}</Notice>}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
        {!isNew ? <Button variant="danger" size="lg" onClick={() => { setConfirmDelete(true); setDeleteErr(undefined); }}>이 호 지우기</Button> : <span />}
        <Button variant="primary" size="lg" onClick={save} busy={busy}>{isNew ? "만들기" : "저장"}</Button>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title="이 매거진 호를 지울까요?"
        confirmLabel="지우기"
        danger
        busy={busy}
        error={deleteErr}
        onConfirm={remove}
        onClose={() => setConfirmDelete(false)}
        effects={["사용자 화면에서 바로 사라져요.", "지운 호는 되돌릴 수 없어요."]}
      >
        <p><b>{initial?.title}</b> · {initial?.month}</p>
      </ConfirmDialog>
    </div>
  );
}

function RecipeIdsPicker({ ids, titles, onAdd, onRemove }: { ids: number[]; titles: Record<number, string>; onAdd: (r: RecipeCard) => void; onRemove: (id: number) => void }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<RecipeCard[]>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function search() {
    if (!q.trim()) return;
    setBusy(true); setError(undefined);
    try { setResults((await api.recipes.list({ q: q.trim(), size: 10 })).items); }
    catch (e) { setError(errorMessage(e)); }
    finally { setBusy(false); }
  }

  return (
    <Field label={`레시피(${ids.length}/12)`} help="공개된 레시피만 넣을 수 있어요.">
      <div className="space-y-2">
        {ids.length > 0 && (
          <ul className="flex flex-wrap gap-1.5">
            {ids.map((id) => (
              <li key={id}><button type="button" className="inline-flex min-h-12 items-center gap-1 rounded-full border border-line bg-white px-3 text-[13px] font-semibold hover:bg-stone" onClick={() => onRemove(id)} aria-label={`레시피 ${id} 빼기`}>
                {titles[id] || `#${id}`} <span aria-hidden>✕</span>
              </button></li>
            ))}
          </ul>
        )}
        <div className="flex gap-2">
          <input className="input" value={q} placeholder="레시피 이름으로 찾기" onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); search(); } }} aria-label="레시피 찾기" />
          <Button type="button" variant="dark" className="min-h-12" busy={busy} onClick={search}>찾기</Button>
        </div>
        {error && <p className="text-[12px] font-semibold" role="alert">{error}</p>}
        {results && (results.length === 0 ? <p className="help">찾은 레시피가 없어요.</p> : (
          <ul className="max-h-56 space-y-1 overflow-y-auto rounded-[12px] border border-line p-1">
            {results.map((r) => {
              const added = ids.includes(r.id);
              return (
                <li key={r.id}>
                  <button type="button" disabled={added || ids.length >= 12} onClick={() => onAdd(r)}
                    className="flex min-h-12 w-full items-center gap-3 rounded-[10px] px-2 text-left hover:bg-stone disabled:opacity-50">
                    {r.coverUrl ? <img src={r.coverUrl} alt="" className="size-9 rounded-[8px] bg-stone object-cover" /> : <span className="size-9 rounded-[8px] bg-stone" aria-hidden />}
                    <span className="min-w-0 flex-1 truncate text-[14px] font-semibold">{r.title}</span>
                    {r.sponsor && <Badge>광고</Badge>}
                    <span className="text-[12px] text-muted">{added ? "넣음" : "+ 넣기"}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        ))}
      </div>
    </Field>
  );
}

"use client";
import { useState } from "react";
import type { Guide, GuideInput, GuideType } from "@sotdam/shared";
import { Async, Badge, Button, Card, ConfirmDialog, Empty, Field, Notice, PageHeader, SplitLayout, cx } from "@/components/ui";
import { FileUpload } from "@/components/upload";
import { api, errorCode, errorMessage, WEB_URL } from "@/lib/api";
import { dateLabel } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";

type MasterGuide = Guide & { relatedRecipeIds?: number[]; adultOnly?: boolean };

const TYPE_LABEL: Record<GuideType, string> = {
  TECHNIQUE: "기법", INGREDIENT_PREP: "손질", FOLK_DRINK: "민속주(성인)", FERMENT_BASICS: "발효 기초", SAFETY: "안전",
};
const TYPES = Object.keys(TYPE_LABEL) as GuideType[];
const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,118}$/;

type Section = { heading: string; text: string; tip: string; imageUrl: string; videoUrl: string };
type Form = {
  isNew: boolean; slug: string; type: GuideType; title: string; summary: string; coverUrl: string; region: string; minutes: string;
  tags: string; sections: Section[]; related: string; sources: string; status: "DRAFT" | "PUBLISHED";
};
const emptySection = (): Section => ({ heading: "", text: "", tip: "", imageUrl: "", videoUrl: "" });
const blank = (): Form => ({
  isNew: true, slug: "", type: "TECHNIQUE", title: "", summary: "", coverUrl: "", region: "", minutes: "5",
  tags: "", sections: [emptySection()], related: "", sources: "", status: "DRAFT",
});
const toForm = (g: MasterGuide): Form => ({
  isNew: false, slug: g.slug, type: g.type, title: g.title, summary: g.summary, coverUrl: g.coverUrl ?? "", region: g.region ?? "",
  minutes: String(g.minutes ?? 5), tags: (g.tags ?? []).join(", "),
  sections: g.sections?.length ? g.sections.map((s) => ({ heading: s.heading ?? "", text: s.text ?? "", tip: s.tip ?? "", imageUrl: s.imageUrl ?? "", videoUrl: s.videoUrl ?? "" })) : [emptySection()],
  related: (g.relatedRecipeIds ?? g.relatedRecipes?.map((r) => r.id) ?? []).join(", "),
  sources: (g.sources ?? []).join("\n"), status: g.status ?? "PUBLISHED",
});

export default function GuidesPage() {
  const list = useLoad(() => api.master.guides() as Promise<MasterGuide[]>, []);
  const [f, setF] = useState<Form>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [safety, setSafety] = useState<string>();
  const [ok, setOk] = useState<string>();
  const [del, setDel] = useState(false);
  const [delBusy, setDelBusy] = useState(false);
  const [delError, setDelError] = useState<string>();
  const [filter, setFilter] = useState<GuideType | "">("");

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((p) => (p ? { ...p, [k]: v } : p));
  const setSec = (i: number, patch: Partial<Section>) => setF((p) => (p ? { ...p, sections: p.sections.map((s, j) => (j === i ? { ...s, ...patch } : s)) } : p));
  const moveSec = (i: number, d: number) => setF((p) => {
    if (!p) return p;
    const j = i + d;
    if (j < 0 || j >= p.sections.length) return p;
    const c = [...p.sections];
    [c[i], c[j]] = [c[j], c[i]];
    return { ...p, sections: c };
  });

  function open(form: Form) { setF(form); setError(undefined); setSafety(undefined); setOk(undefined); }

  async function save() {
    if (!f) return;
    setError(undefined); setSafety(undefined); setOk(undefined);
    const slug = f.slug.trim();
    if (f.isNew && !SLUG_RE.test(slug)) { setError("주소(slug)는 영문 소문자·숫자·-로 2자 이상 써 주세요. 예: knife-basics"); return; }
    if (!f.title.trim() || !f.summary.trim()) { setError("제목과 한 줄 소개를 써 주세요."); return; }
    const sections = f.sections.filter((s) => s.heading.trim() && s.text.trim());
    if (sections.length === 0) { setError("제목과 본문이 있는 문단을 한 개 이상 써 주세요."); return; }
    const ids = f.related.split(/[,\s]+/).filter(Boolean).map(Number);
    if (ids.some((n) => !Number.isInteger(n) || n <= 0)) { setError("관련 레시피 번호는 숫자만 쉼표로 나눠 써 주세요."); return; }
    const body: GuideInput = {
      slug, type: f.type, title: f.title.trim(), summary: f.summary.trim(),
      coverUrl: f.coverUrl.trim() || undefined, region: f.region.trim() || undefined,
      minutes: Math.max(1, Math.round(Number(f.minutes) || 5)),
      tags: f.tags.split(",").map((t) => t.trim()).filter(Boolean),
      sections: sections.map((s) => ({
        heading: s.heading.trim(), text: s.text.trim(), tip: s.tip.trim() || undefined,
        imageUrl: s.imageUrl.trim() || undefined, videoUrl: s.videoUrl.trim() || undefined,
      })),
      relatedRecipeIds: ids,
      sources: f.sources.split("\n").map((s) => s.trim()).filter(Boolean),
      status: f.status,
    };
    setBusy(true);
    try {
      const saved = (await api.master.saveGuide(body)) as MasterGuide;
      list.setData((prev) => {
        const arr = prev ?? [];
        return arr.some((g) => g.slug === saved.slug) ? arr.map((g) => (g.slug === saved.slug ? saved : g)) : [saved, ...arr];
      });
      setF(toForm(saved));
      setOk(saved.status === "DRAFT" ? "임시 저장했어요(사용자에게는 안 보여요)." : "저장했어요. 사용자 화면에 공개됐어요.");
    } catch (e) {
      if (errorCode(e) === "SAFETY_BLOCKED") setSafety(errorMessage(e));
      else setError(errorMessage(e));
    } finally { setBusy(false); }
  }

  async function remove() {
    if (!f || f.isNew) return;
    setDelBusy(true); setDelError(undefined);
    try {
      await api.master.deleteGuide(f.slug);
      list.setData((prev) => (prev ?? []).filter((g) => g.slug !== f.slug));
      setDel(false); setF(undefined); setOk(undefined);
    } catch (e) { setDelError(errorMessage(e)); }
    finally { setDelBusy(false); }
  }

  const listPane = (
    <Card pad={false} title={list.data ? `가이드 ${list.data.length}개` : "가이드"}>
      <div className="p-3">
        <select className="input mb-2" aria-label="종류로 거르기" value={filter} onChange={(e) => setFilter(e.target.value as GuideType | "")}>
          <option value="">모든 종류</option>
          {TYPES.map((t) => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}
        </select>
        <Async state={list} rows={5} empty={(d) => (d.length === 0 ? <Empty title="아직 가이드가 없어요" /> : null)}>
          {(d) => (
            <ul className="space-y-1.5">
              {d.filter((g) => !filter || g.type === filter).map((g) => {
                const active = f && !f.isNew && f.slug === g.slug;
                return (
                  <li key={g.slug}>
                    <button type="button" onClick={() => open(toForm(g))} aria-current={active || undefined}
                      className={cx("block min-h-12 w-full rounded-[14px] border px-3 py-2 text-left", active ? "border-ink" : "border-line hover:border-ink/40")}>
                      <span className="block truncate text-[14px] font-semibold">{g.title}</span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-1 text-[12px] text-muted">
                        <Badge>{TYPE_LABEL[g.type] ?? g.type}</Badge>
                        <Badge tone={g.status === "DRAFT" ? "neutral" : "olive"}>{g.status === "DRAFT" ? "임시" : "공개"}</Badge>
                        {g.adultOnly && <Badge tone="ink">성인</Badge>}
                        <span>{dateLabel(g.updatedAt)}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Async>
        <Button variant="outline" size="lg" className="mt-3 w-full" onClick={() => open(blank())}>+ 새 가이드</Button>
      </div>
    </Card>
  );

  return (
    <>
      <PageHeader title="가이드" desc="기법·손질·발효 기초·민속주·안전 가이드를 쓰고 고쳐요. 문장은 직접 새로 쓰고 출처를 남겨요." />
      <SplitLayout asideLabel="가이드 목록" aside={listPane}>
        {!f ? (
          <div className="rounded-[18px] border border-dashed border-line px-6 py-14 text-center">
            <p className="font-serif text-[20px] font-bold">고칠 가이드를 골라 주세요</p>
            <p className="mx-auto mt-1 max-w-md text-[14px] text-muted">오른쪽 목록에서 가이드를 누르거나 새로 만들어요.</p>
            <Button variant="primary" size="lg" className="mt-5" onClick={() => open(blank())}>새 가이드</Button>
          </div>
        ) : (
          <div className="space-y-4">
            <Card
              title={f.isNew ? "새 가이드" : f.title || f.slug}
              desc={f.isNew ? undefined : `/guides/${f.slug}`}
              actions={!f.isNew ? <>
                <a className="text-[13px] font-semibold text-olive underline-offset-2 hover:underline" href={`${WEB_URL}/guides/${f.slug}`} target="_blank" rel="noreferrer">사용자 화면 ↗</a>
                <Button size="sm" variant="ghost" className="min-h-12" onClick={() => { setDelError(undefined); setDel(true); }}>삭제</Button>
              </> : undefined}
            >
              <div className="grid gap-4 md:grid-cols-2">
                <Field label="주소(slug)" help={f.isNew ? "영문 소문자·숫자·- (만든 뒤에는 바꿀 수 없어요)" : "바꿀 수 없어요"}>
                  <input className="input" value={f.slug} disabled={!f.isNew} onChange={(e) => set("slug", e.target.value.toLowerCase())} placeholder="knife-basics" />
                </Field>
                <Field label="종류">
                  <select className="input" value={f.type} onChange={(e) => set("type", e.target.value as GuideType)}>
                    {TYPES.map((t) => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}
                  </select>
                </Field>
                {f.type === "FOLK_DRINK" && (
                  <div className="md:col-span-2">
                    <Notice tone="info" title="민속주 가이드는 성인 인증 사용자에게만 보여요">
                      발효주·담금주만 다루고 증류 방법은 쓸 수 없어요. 본문에 &ldquo;판매하려면 주류 제조면허가 필요해요&rdquo; 안내를 넣어 주세요.
                    </Notice>
                  </div>
                )}
                <Field label="제목" className="md:col-span-2"><input className="input" maxLength={120} value={f.title} onChange={(e) => set("title", e.target.value)} /></Field>
                <Field label="한 줄 소개" className="md:col-span-2"><textarea className="input min-h-16" maxLength={300} value={f.summary} onChange={(e) => set("summary", e.target.value)} /></Field>
                <Field label="지역 (선택)" help="민속주·향토 음식이면 지역 이름"><input className="input" value={f.region} onChange={(e) => set("region", e.target.value)} placeholder="예: 경북 안동" /></Field>
                <Field label="읽는 시간(분)"><input className="input" type="number" min={1} max={600} value={f.minutes} onChange={(e) => set("minutes", e.target.value)} /></Field>
                <Field label="태그" className="md:col-span-2" help="쉼표로 나눠요"><input className="input" value={f.tags} onChange={(e) => set("tags", e.target.value)} placeholder="칼질, 기초" /></Field>
                <Field label="대표 사진 (선택)" className="md:col-span-2">
                  <FileUpload purpose="GUIDE" label="대표 사진" value={f.coverUrl} onChange={(url) => set("coverUrl", url)} />
                </Field>
              </div>
            </Card>

            <Card title="본문 문단" desc="문단마다 제목과 본문이 있어야 저장돼요. 팁·사진·영상은 선택이에요.">
              <ol className="space-y-3">
                {f.sections.map((s, i) => (
                  <li key={i} className="rounded-[14px] border border-line bg-paper p-3">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="flex size-7 items-center justify-center rounded-full bg-ink text-[13px] font-bold text-white">{i + 1}</span>
                      <div className="flex gap-1">
                        <Button size="sm" variant="ghost" className="min-h-12" onClick={() => moveSec(i, -1)} disabled={i === 0} aria-label={`${i + 1}번 문단 위로`}>↑</Button>
                        <Button size="sm" variant="ghost" className="min-h-12" onClick={() => moveSec(i, 1)} disabled={i === f.sections.length - 1} aria-label={`${i + 1}번 문단 아래로`}>↓</Button>
                        <Button size="sm" variant="ghost" className="min-h-12" onClick={() => set("sections", f.sections.filter((_, j) => j !== i))} disabled={f.sections.length === 1} aria-label={`${i + 1}번 문단 삭제`}>삭제</Button>
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Field label="문단 제목"><input className="input" value={s.heading} onChange={(e) => setSec(i, { heading: e.target.value })} /></Field>
                      <Field label="본문"><textarea className="input min-h-28" value={s.text} onChange={(e) => setSec(i, { text: e.target.value })} /></Field>
                      <Field label="팁 (선택)"><input className="input" value={s.tip} onChange={(e) => setSec(i, { tip: e.target.value })} /></Field>
                      <Field label="사진 (선택)"><FileUpload compact purpose="GUIDE" label="문단 사진" value={s.imageUrl} onChange={(url) => setSec(i, { imageUrl: url })} /></Field>
                      <Field label="영상 주소 (선택)"><input className="input" type="url" value={s.videoUrl} onChange={(e) => setSec(i, { videoUrl: e.target.value })} placeholder="https://" /></Field>
                    </div>
                  </li>
                ))}
              </ol>
              <Button variant="outline" className="mt-3 min-h-12" onClick={() => set("sections", [...f.sections, emptySection()])}>+ 문단 추가</Button>
            </Card>

            <Card title="연결·출처·공개">
              <div className="grid gap-4 md:grid-cols-2">
                <Field label="관련 레시피 번호" help="쉼표로 나눠요. 공개 레시피만 사용자에게 보여요."><input className="input" value={f.related} onChange={(e) => set("related", e.target.value)} placeholder="12, 34" /></Field>
                <div>
                  <span className="label">상태</span>
                  <div className="flex gap-1.5" role="radiogroup" aria-label="공개 상태">
                    {(["DRAFT", "PUBLISHED"] as const).map((st) => (
                      <button key={st} type="button" role="radio" aria-checked={f.status === st} onClick={() => set("status", st)}
                        className={cx("min-h-12 flex-1 rounded-full border px-4 text-[14px] font-semibold", f.status === st ? "border-ink bg-ink text-white" : "border-line bg-white")}>
                        {st === "DRAFT" ? "임시(안 보임)" : "공개"}
                      </button>
                    ))}
                  </div>
                </div>
                <Field label="출처" className="md:col-span-2" help="한 줄에 하나. 비우면 'SOTDAM 편집팀 직접 작성'으로 저장돼요.">
                  <textarea className="input min-h-20" value={f.sources} onChange={(e) => set("sources", e.target.value)} />
                </Field>
              </div>
            </Card>

            {safety && (
              <Notice tone="danger" title="안전 기준 때문에 저장할 수 없어요">
                <p>{safety}</p>
                <p className="mt-1">독성 약초 이름(백선피·만병초·초오·자리공)은 &lsquo;쓰지 마세요·절대 금지&rsquo; 같은 경고 문단 안에서만 쓸 수 있어요. 민속주 가이드는 증류 방법을 다룰 수 없어요.</p>
              </Notice>
            )}
            {error && <Notice tone="neutral" title="확인해 주세요">{error}</Notice>}
            {ok && <Notice tone="ok">{ok}</Notice>}
            <div className="sticky bottom-0 flex flex-wrap justify-end gap-2 border-t border-line bg-paper/95 py-3 backdrop-blur">
              <Button variant="ghost" size="lg" onClick={() => setF(undefined)} disabled={busy}>닫기</Button>
              <Button variant="primary" size="lg" onClick={save} busy={busy}>{f.status === "DRAFT" ? "임시 저장" : "저장하고 공개"}</Button>
            </div>
          </div>
        )}
      </SplitLayout>

      <ConfirmDialog open={del} title="가이드를 삭제할까요?" danger confirmLabel="삭제" busy={delBusy} error={delError} onConfirm={remove} onClose={() => setDel(false)}
        effects={["사용자 화면과 제철 피드에서 바로 빠져요.", "이 가이드로 연결된 링크는 '찾을 수 없음'이 돼요.", "되돌릴 수 없어요. 잠시 숨기려면 '임시'로 저장하세요."]}>
        <p><b>{f?.title}</b> ({f?.slug})</p>
      </ConfirmDialog>
    </>
  );
}

"use client";
import { useMemo, useState } from "react";
import {
  categoryLabel, countryName, levelLabel, safetyCheck, safetyLabel,
  type Access, type Category, type Course, type Level, type RecipeCard, type RecipeDetail, type RecipeStatus, type SafetyTag,
} from "@sotdam/shared";
import { api, errorCode, errorMessage, fieldErrors } from "@/lib/api";
import { accessLabel, allergenLabel, COURSES, courseLabel, dietLabel, recipeStatusLabel, won } from "@/lib/format";
import { PriceTierSelect } from "./price-tier";
import { Badge, Button, Card, Checklist, ConfirmDialog, cx, Field, Notice, SplitLayout, Toggle, type CheckState, type Tone } from "./ui";
import { FileUpload } from "./upload";

export type WithStatus = RecipeCard & { status?: RecipeStatus; rejectReason?: string };
export const statusTone: Record<RecipeStatus, Tone> = { DRAFT: "neutral", REVIEW: "saffron", PUBLISHED: "olive", REJECTED: "ink", HIDDEN: "ink", PRIVATE: "neutral" };

export function StatusBadge({ status }: { status?: RecipeStatus }) {
  if (!status) return <Badge>상태 미확인</Badge>;
  return <Badge tone={statusTone[status]}>{recipeStatusLabel[status]}</Badge>;
}

const STEP_MAX = 60;
const SAFETY_TAGS = Object.keys(safetyLabel) as SafetyTag[];
const SAFETY_SHORT: Record<SafetyTag, string> = { KNIFE: "칼", FIRE: "불", HOT: "뜨거움", RAW_MEAT: "날고기", ALCOHOL: "술" };
export const PLEDGE = "직접 만든 레시피이며 다른 사이트의 문장·사진을 복사하지 않았어요";

type IngRow = { name: string; household: string; grams: string; note: string };
type StepRow = { text: string; needs: string; timerSeconds: string; timerLabel: string; safety: SafetyTag[]; imageUrl: string; loopVideoUrl?: string };
type AdvRow = { k: string; v: string };
type Base = {
  title: string; summary: string; country: string; category: Category; level: Level;
  minutes: string; servings: string; coverUrl: string; access: Access; priceKrw: string; adultOnly: boolean;
  course: Course | "";
};

const emptyIng = (): IngRow => ({ name: "", household: "", grams: "", note: "" });
const emptyStep = (): StepRow => ({ text: "", needs: "", timerSeconds: "", timerLabel: "", safety: [], imageUrl: "" });

function fromDetail(d?: RecipeDetail): { base: Base; ings: IngRow[]; steps: StepRow[]; adv: AdvRow[] } {
  return {
    base: {
      title: d?.title ?? "",
      summary: d?.summary ?? "",
      country: d?.country ?? "KR",
      category: d?.category ?? "COOKING",
      level: d?.level ?? "EASY",
      minutes: d?.minutes ? String(d.minutes) : "",
      servings: d?.servings ? String(d.servings) : "2",
      coverUrl: d?.coverUrl ?? "",
      access: d?.access ?? "FREE",
      priceKrw: d?.priceKrw ? String(d.priceKrw) : "",
      adultOnly: d?.adultOnly ?? false,
      course: d?.course ?? "",
    },
    ings: d?.ingredients?.length
      ? d.ingredients.map((i) => ({ name: i.name, household: i.household, grams: i.grams != null ? String(i.grams) : "", note: i.note ?? "" }))
      : [emptyIng(), emptyIng(), emptyIng()],
    steps: d?.steps?.length
      ? [...d.steps].sort((a, b) => a.order - b.order).map((s) => ({
          text: s.text, needs: s.needs.join(", "), timerSeconds: s.timerSeconds ? String(s.timerSeconds) : "",
          timerLabel: s.timerLabel ?? "", safety: [...s.safety], imageUrl: s.imageUrl ?? "", loopVideoUrl: s.loopVideoUrl,
        }))
      : [emptyStep(), emptyStep()],
    adv: d?.advanced ? Object.entries(d.advanced).map(([k, v]) => ({ k, v })) : [],
  };
}

const toInt = (s: string) => {
  const n = Number(s);
  return s.trim() === "" || !Number.isFinite(n) ? undefined : Math.round(n);
};

export function RecipeEditor({ initial }: { initial?: RecipeDetail & { status?: RecipeStatus; rejectReason?: string } }) {
  const init = useMemo(() => fromDetail(initial), [initial]);
  const [id, setId] = useState<number | undefined>(initial?.id);
  const [status, setStatus] = useState<RecipeStatus | undefined>(initial?.status);
  const [base, setBase] = useState<Base>(init.base);
  const [ings, setIngs] = useState<IngRow[]>(init.ings);
  const [steps, setSteps] = useState<StepRow[]>(init.steps);
  const [adv, setAdv] = useState<AdvRow[]>(init.adv);
  const [pledge, setPledge] = useState(false);
  const [busy, setBusy] = useState<"save" | "submit" | null>(null);
  const [problems, setProblems] = useState<string[]>([]);
  const [safetyProblems, setSafetyProblems] = useState<string[]>([]);
  const [okMsg, setOkMsg] = useState<string>();
  const [fErrors, setFErrors] = useState<Record<string, string>>({});
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  // 서버가 저장할 때마다 재료 사전으로 자동 계산하는 값(읽기 전용 미리보기)
  const [derived, setDerived] = useState<RecipeDetail | undefined>(initial);
  // v4 향토 지역(나라 안 지역) — 저장할 때 따로 보낸다(PUT /studio/recipes/{id}/region)
  const [region, setRegion] = useState(initial?.region ?? "");
  const [savedRegion, setSavedRegion] = useState(initial?.region ?? "");

  const set = <K extends keyof Base>(k: K, v: Base[K]) => setBase((b) => ({ ...b, [k]: v }));
  const upd = <T,>(arr: T[], i: number, patch: Partial<T>) => arr.map((x, j) => (j === i ? { ...x, ...patch } : x));
  const move = <T,>(arr: T[], i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= arr.length) return arr;
    const c = [...arr];
    [c[i], c[j]] = [c[j], c[i]];
    return c;
  };

  const hasAlcoholTag = steps.some((s) => s.safety.includes("ALCOHOL"));
  const locked = status === "REVIEW";

  function payload(): Partial<RecipeDetail> {
    const advanced: Record<string, string> = {};
    for (const a of adv) if (a.k.trim()) advanced[a.k.trim()] = a.v;
    return {
      title: base.title.trim(),
      summary: base.summary.trim(),
      country: base.country,
      category: base.category,
      level: base.level,
      minutes: toInt(base.minutes),
      servings: toInt(base.servings),
      coverUrl: base.coverUrl.trim(),
      access: base.access,
      priceKrw: base.access === "PAID" ? toInt(base.priceKrw) : undefined,
      adultOnly: base.adultOnly,
      course: base.course || undefined,
      ingredients: ings.filter((i) => i.name.trim()).map((i) => ({
        name: i.name.trim(), household: i.household.trim(), grams: toInt(i.grams), note: i.note.trim() || undefined,
      })),
      steps: steps.filter((s) => s.text.trim()).map((s, idx) => ({
        order: idx + 1,
        text: s.text.trim(),
        needs: s.needs.split(",").map((n) => n.trim()).filter(Boolean),
        timerSeconds: toInt(s.timerSeconds),
        timerLabel: s.timerLabel.trim() || undefined,
        safety: s.safety,
        imageUrl: s.imageUrl.trim() || undefined,
        loopVideoUrl: s.loopVideoUrl,
      })),
      advanced: Object.keys(advanced).length ? advanced : undefined,
    };
  }

  function runSafety(): string[] {
    const texts = [
      base.title, base.summary,
      ...ings.flatMap((i) => [i.name, i.note]),
      ...steps.flatMap((s) => [s.text, s.needs, s.timerLabel]),
      ...adv.flatMap((a) => [a.k, a.v]),
    ];
    return safetyCheck(texts).problems;
  }

  function validateForSubmit(): string[] {
    const p: string[] = [];
    const body = payload();
    if (!body.title) p.push("레시피 이름을 써 주세요.");
    if (!body.summary) p.push("한 줄 소개를 써 주세요.");
    if (!body.minutes || body.minutes <= 0) p.push("걸리는 시간(분)을 써 주세요.");
    if (!body.servings || body.servings <= 0) p.push("몇 인분인지 써 주세요.");
    if (!body.coverUrl) p.push("대표 사진을 올려 주세요.");
    if (!body.ingredients?.length) p.push("재료를 1개 이상 넣어 주세요.");
    if (body.ingredients?.some((i) => !i.household)) p.push("모든 재료에 집에서 쓰는 단위(예: 1컵)를 써 주세요.");
    if (!body.steps?.length) p.push("만드는 단계를 1개 이상 넣어 주세요.");
    if (base.access === "PAID" && !(toInt(base.priceKrw)! > 0)) p.push("단품 가격을 입력해 주세요.");
    if (!pledge) p.push("독창성 서약에 체크해 주세요.");
    return p;
  }

  async function save(): Promise<number | undefined> {
    const body = payload();
    if (!body.title) { setProblems(["임시 저장하려면 레시피 이름이 필요해요."]); return; }
    const res = id ? await api.studio.updateRecipe(id, body) : await api.studio.createRecipe(body);
    const r = res as RecipeDetail & { status?: RecipeStatus };
    if (r?.status) setStatus(r.status);
    if (r?.id) setDerived(r);
    const rid = r?.id ?? id;
    if (rid && region.trim() !== savedRegion) {
      await api.studio.setRecipeRegion(rid, region.trim() || null);
      setSavedRegion(region.trim());
    }
    if (!id && r?.id) {
      setId(r.id);
      // 다시 마운트하지 않고 주소만 바꾼다(작성 중 상태 유지).
      window.history.replaceState(null, "", `/studio/recipes/${r.id}`);
    }
    return r?.id ?? id;
  }

  function handleError(e: unknown) {
    setFErrors(fieldErrors(e));
    if (errorCode(e) === "SAFETY_BLOCKED") setSafetyProblems([errorMessage(e)]);
    else setProblems([errorMessage(e)]);
  }

  async function onSave() {
    setProblems([]); setSafetyProblems([]); setOkMsg(undefined); setFErrors({});
    setBusy("save");
    try {
      const rid = await save();
      if (rid) setOkMsg("임시 저장했어요.");
    } catch (e) { handleError(e); } finally { setBusy(null); }
  }

  async function onSubmit() {
    setProblems([]); setSafetyProblems([]); setOkMsg(undefined); setFErrors({});
    const safety = runSafety();
    if (hasAlcoholTag && !base.adultOnly) safety.push("술이 들어가는 단계가 있어요. '성인 전용'을 켜야 검수를 요청할 수 있어요.");
    if (safety.length) { setSafetyProblems(safety); return; }
    const p = validateForSubmit();
    if (p.length) { setProblems(p); return; }
    setConfirmSubmit(true);
  }

  async function doSubmit() {
    setBusy("submit");
    try {
      const rid = await save();
      if (!rid) return;
      const r = (await api.studio.submit(rid)) as RecipeDetail & { status?: RecipeStatus };
      setStatus(r?.status ?? "REVIEW");
      setOkMsg("검수를 요청했어요. 보통 2영업일 안에 결과를 알려 드려요.");
      setConfirmSubmit(false);
    } catch (e) { setConfirmSubmit(false); handleError(e); } finally { setBusy(null); }
  }

  // §9 진행은 체크리스트로
  const filledIngs = ings.filter((i) => i.name.trim());
  const checks: { label: string; desc?: string; ok: boolean }[] = [
    { label: "기본 정보", desc: "이름 · 소개 · 시간 · 인분", ok: !!(base.title.trim() && base.summary.trim() && toInt(base.minutes)! > 0 && toInt(base.servings)! > 0) },
    { label: "대표 사진", ok: !!base.coverUrl.trim() },
    { label: "재료", desc: "집 단위(예: 1컵)까지", ok: filledIngs.length > 0 && filledIngs.every((i) => i.household.trim()) },
    { label: "만드는 단계", desc: `한 단계 한 문장, ${STEP_MAX}자 이하`, ok: steps.some((s) => s.text.trim()) && steps.every((s) => s.text.trim().length <= STEP_MAX) },
    ...(base.access === "PAID" ? [{ label: "단품 가격", ok: toInt(base.priceKrw)! > 0 }] : []),
    { label: "안전 · 독창성 서약", ok: pledge && !(hasAlcoholTag && !base.adultOnly) },
  ];
  const submitted = status === "REVIEW" || status === "PUBLISHED";
  let currentSet = false;
  const checklist: { label: string; desc?: string; state: CheckState }[] = [...checks, { label: "검수 요청", desc: "보통 2영업일 안에 결과를 알려 드려요", ok: submitted }].map((c) => {
    const done = submitted || c.ok;
    const state: CheckState = done ? "done" : !currentSet ? ((currentSet = true), "current") : "todo";
    return { label: c.label, desc: c.desc, state };
  });

  return (
    <SplitLayout
      asideLabel="등록 진행"
      aside={
        <Card title="등록 진행" desc={submitted ? "검수 요청까지 마쳤어요." : `${checks.filter((c) => c.ok).length}/${checks.length} 준비됨`}>
          <Checklist label="레시피 등록 단계" items={checklist} />
        </Card>
      }
    >
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={status ?? (id ? undefined : "DRAFT")} />
        {initial?.verified && <Badge tone="sage">검증됨</Badge>}
        {status === "PUBLISHED" && <span className="text-[13px] text-muted">공개 중인 레시피를 고치면 다시 검수를 거쳐요.</span>}
      </div>
      {status === "REJECTED" && (
        <Notice tone="neutral" title="반려된 레시피예요">
          {initial?.rejectReason ? `사유: ${initial.rejectReason}` : "검수 의견을 반영해 고친 뒤 다시 검수를 요청해 주세요."}
        </Notice>
      )}
      {locked && <Notice tone="info" title="검수 중이에요">검수가 끝날 때까지 수정할 수 없어요.</Notice>}

      <fieldset disabled={locked} className="space-y-4">
        <Card title="기본 정보">
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="레시피 이름" className="md:col-span-2" error={fErrors.title}>
              <input className="input" value={base.title} onChange={(e) => set("title", e.target.value)} placeholder="예: 엄마 손 김치볶음밥" maxLength={80} />
            </Field>
            <Field label="한 줄 소개" className="md:col-span-2" error={fErrors.summary} help="이 요리가 왜 좋은지 한 문장으로.">
              <textarea className="input min-h-20" value={base.summary} onChange={(e) => set("summary", e.target.value)} maxLength={300} />
            </Field>
            <Field label="나라">
              <select className="input" value={base.country} onChange={(e) => set("country", e.target.value)}>
                {Object.entries(countryName).map(([code, name]) => <option key={code} value={code}>{name}</option>)}
              </select>
            </Field>
            <Field label="향토 지역(선택)" help="나라 안의 지역이에요. 예: 전라도, 경상도 — 지역별로 레시피를 찾을 때 쓰여요.">
              <input className="input" maxLength={40} value={region} onChange={(e) => setRegion(e.target.value)} placeholder="예: 전라도" />
            </Field>
            <Field label="분류">
              <select className="input" value={base.category} onChange={(e) => set("category", e.target.value as Category)}>
                {(Object.keys(categoryLabel) as Category[]).map((c) => <option key={c} value={c}>{categoryLabel[c]}</option>)}
              </select>
            </Field>
            <Field label="난이도">
              <div className="flex gap-1.5" role="radiogroup" aria-label="난이도">
                {(Object.keys(levelLabel) as Level[]).map((l) => (
                  <button key={l} type="button" role="radio" aria-checked={base.level === l} onClick={() => set("level", l)}
                    className={cx("flex-1 rounded-full border px-3 py-2 text-[14px] font-semibold", base.level === l ? "border-ink bg-ink text-white" : "border-line bg-stone")}>
                    {levelLabel[l]}
                  </button>
                ))}
              </div>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="걸리는 시간(분)" error={fErrors.minutes}>
                <input className="input" inputMode="numeric" type="number" min={1} value={base.minutes} onChange={(e) => set("minutes", e.target.value)} />
              </Field>
              <Field label="인분" error={fErrors.servings}>
                <input className="input" inputMode="numeric" type="number" min={1} value={base.servings} onChange={(e) => set("servings", e.target.value)} />
              </Field>
            </div>
            <Field label="대표 사진" className="md:col-span-2" error={fErrors.coverUrl} help="직접 찍은 사진만 올려 주세요.">
              <FileUpload purpose="RECIPE_COVER" label="대표 사진" value={base.coverUrl} onChange={(url) => set("coverUrl", url)} disabled={locked} />
            </Field>
            <Field label="이용 방식" help="무료: 누구나 · 구독: 구독자 풀에서 배분 · 단품: 판매가 순매출의 70%">
              <select className="input" value={base.access} onChange={(e) => set("access", e.target.value as Access)}>
                {(Object.keys(accessLabel) as Access[]).map((a) => <option key={a} value={a}>{accessLabel[a]}</option>)}
              </select>
            </Field>
            {base.access === "PAID" && (
              <PriceTierSelect label="단품 가격(원, 부가세 포함)" value={base.priceKrw} onChange={(v) => set("priceKrw", v)} error={fErrors.priceKrw} />
            )}
            <Field label="식단 역할" help="밥·국·반찬 조합 식단에 쓰여요. '자동'이면 재료를 보고 서버가 정해요.">
              <select className="input" value={base.course} onChange={(e) => set("course", e.target.value as Course | "")}>
                <option value="">자동{derived?.course ? ` (지금: ${courseLabel[derived.course]})` : ""}</option>
                {COURSES.map((c) => <option key={c} value={c}>{courseLabel[c]}</option>)}
              </select>
            </Field>
            <div className="md:col-span-2">
              <Toggle
                checked={base.adultOnly}
                onChange={(v) => set("adultOnly", v)}
                label="성인 전용 (술 빚기·담금주)"
                desc="성인 인증한 회원에게만 보여요. 증류 방법은 다룰 수 없어요."
              />
            </div>
          </div>
        </Card>

        <DerivedPreview d={derived} />

        <Card title="재료" desc="집에서 쓰는 단위(컵·숟가락)를 먼저, 정확한 그램은 '자세히 보기'에 나와요.">
          <div className="space-y-2">
            <div className="hidden grid-cols-[1.4fr_1fr_0.7fr_1fr_auto] gap-2 px-1 text-[12px] font-semibold text-muted md:grid">
              <span>재료 이름</span><span>집 단위</span><span>그램</span><span>메모</span><span className="w-8" />
            </div>
            {ings.map((r, i) => (
              <div key={i} className="grid grid-cols-2 gap-2 rounded-[12px] border border-line p-2 md:grid-cols-[1.4fr_1fr_0.7fr_1fr_auto] md:border-0 md:p-0">
                <input className="input col-span-2 md:col-span-1" aria-label={`재료 ${i + 1} 이름`} placeholder="예: 밥" value={r.name} onChange={(e) => setIngs(upd(ings, i, { name: e.target.value }))} />
                <input className="input" aria-label={`재료 ${i + 1} 집 단위`} placeholder="1공기" value={r.household} onChange={(e) => setIngs(upd(ings, i, { household: e.target.value }))} />
                <input className="input" aria-label={`재료 ${i + 1} 그램`} type="number" min={0} placeholder="210" value={r.grams} onChange={(e) => setIngs(upd(ings, i, { grams: e.target.value }))} />
                <input className="input" aria-label={`재료 ${i + 1} 메모`} placeholder="찬밥이 좋아요" value={r.note} onChange={(e) => setIngs(upd(ings, i, { note: e.target.value }))} />
                <button type="button" className="rounded-full px-2 text-muted hover:bg-stone" aria-label={`재료 ${i + 1} 삭제`} onClick={() => setIngs(ings.filter((_, j) => j !== i))}>✕</button>
              </div>
            ))}
            <Button type="button" size="sm" variant="outline" onClick={() => setIngs([...ings, emptyIng()])}>+ 재료 추가</Button>
          </div>
        </Card>

        <Card title="만드는 단계" desc={`한 단계에 한 문장(${STEP_MAX}자 이하). 요리 모드에서 큰 글자 한 화면으로 보여요.`}>
          <ol className="space-y-3">
            {steps.map((s, i) => {
              const long = s.text.trim().length > STEP_MAX;
              return (
                <li key={i} className="rounded-[14px] border border-line bg-paper p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="flex size-7 items-center justify-center rounded-full bg-ink text-[13px] font-bold text-white">{i + 1}</span>
                    <div className="flex gap-1">
                      <Button type="button" size="sm" variant="ghost" onClick={() => setSteps(move(steps, i, -1))} disabled={i === 0} aria-label={`${i + 1}단계 위로`}>↑</Button>
                      <Button type="button" size="sm" variant="ghost" onClick={() => setSteps(move(steps, i, 1))} disabled={i === steps.length - 1} aria-label={`${i + 1}단계 아래로`}>↓</Button>
                      <Button type="button" size="sm" variant="ghost" onClick={() => setSteps(steps.filter((_, j) => j !== i))} aria-label={`${i + 1}단계 삭제`}>삭제</Button>
                    </div>
                  </div>
                  <textarea
                    className={cx("input min-h-16", long && "border-saffron-deep")}
                    aria-label={`${i + 1}단계 문장`}
                    placeholder="예: 팬에 기름을 두르고 김치를 2분 볶아요."
                    value={s.text}
                    onChange={(e) => setSteps(upd(steps, i, { text: e.target.value }))}
                  />
                  <div className="mt-1 flex justify-between text-[12px]">
                    <span className={long ? "font-semibold text-ink" : "text-muted"}>{long ? "한 문장으로 줄여 주세요" : ""}</span>
                    <span className={cx("tabular-nums", long ? "font-semibold text-saffron-deep" : "text-muted")}>{s.text.trim().length}/{STEP_MAX}</span>
                  </div>
                  <div className="mt-2 grid gap-2 md:grid-cols-[1.5fr_0.6fr_1fr]">
                    <Field label="이 단계에 필요한 것" help="쉼표로 구분 (예: 팬, 김치)">
                      <input className="input" value={s.needs} onChange={(e) => setSteps(upd(steps, i, { needs: e.target.value }))} />
                    </Field>
                    <Field label="타이머(초)">
                      <input className="input" type="number" min={0} value={s.timerSeconds} onChange={(e) => setSteps(upd(steps, i, { timerSeconds: e.target.value }))} />
                    </Field>
                    <Field label="타이머 이름">
                      <input className="input" placeholder="김치 볶기" value={s.timerLabel} onChange={(e) => setSteps(upd(steps, i, { timerLabel: e.target.value }))} />
                    </Field>
                  </div>
                  <div className="mt-2">
                    <span className="label">안전 안내</span>
                    <div className="flex flex-wrap gap-1.5">
                      {SAFETY_TAGS.map((t) => {
                        const on = s.safety.includes(t);
                        return (
                          <button key={t} type="button" aria-pressed={on} title={safetyLabel[t]}
                            onClick={() => setSteps(upd(steps, i, { safety: on ? s.safety.filter((x) => x !== t) : [...s.safety, t] }))}
                            className={cx("flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[13px] font-semibold", on ? "border-tomato bg-tomato-soft text-tomato" : "border-line bg-white text-muted")}>
                            {on && <span className="size-1.5 rounded-full bg-tomato" aria-hidden />}{SAFETY_SHORT[t]}
                          </button>
                        );
                      })}
                    </div>
                    {s.safety.length > 0 && <p className="help">{s.safety.map((t) => safetyLabel[t]).join(" ")}</p>}
                  </div>
                  <div className="mt-3">
                    <span className="label">단계 사진 (선택)</span>
                    <FileUpload compact purpose="RECIPE_STEP" label="단계 사진" value={s.imageUrl} onChange={(url) => setSteps((prev) => upd(prev, i, { imageUrl: url }))} disabled={locked} />
                  </div>
                </li>
              );
            })}
          </ol>
          <Button type="button" size="sm" variant="outline" className="mt-3" onClick={() => setSteps([...steps, emptyStep()])}>+ 단계 추가</Button>
        </Card>

        <Card title="자세히 보기 (선택)" desc="베이커스 %, 수화율, OG/FG 같은 전문 값은 여기에만 둬요.">
          <div className="space-y-2">
            {adv.map((a, i) => (
              <div key={i} className="grid grid-cols-[1fr_1.5fr_auto] gap-2">
                <input className="input" aria-label={`항목 ${i + 1} 이름`} placeholder="수화율" value={a.k} onChange={(e) => setAdv(upd(adv, i, { k: e.target.value }))} />
                <input className="input" aria-label={`항목 ${i + 1} 값`} placeholder="72%" value={a.v} onChange={(e) => setAdv(upd(adv, i, { v: e.target.value }))} />
                <button type="button" className="rounded-full px-2 text-muted hover:bg-stone" aria-label={`항목 ${i + 1} 삭제`} onClick={() => setAdv(adv.filter((_, j) => j !== i))}>✕</button>
              </div>
            ))}
            <Button type="button" size="sm" variant="outline" onClick={() => setAdv([...adv, { k: "", v: "" }])}>+ 항목 추가</Button>
          </div>
        </Card>

        <Card title="검수 요청 전 확인">
          <div className="space-y-3">
            <Notice tone="neutral">
              <b>AI로 가져온 레시피는 사실만 남겨요.</b> 다른 곳의 레시피를 AI로 불러왔다면 재료·분량·온도·시간 같은 사실만 쓰이고,
              문장과 사진은 쓰이지 않아요. 단계 문장은 직접 다시 써 주세요. 남의 문장·사진이 확인되면 반려되고 수익 배분에서 빠져요.
            </Notice>
            <label className="flex cursor-pointer items-start gap-3 rounded-[14px] border border-line bg-stone p-3">
              <input type="checkbox" className="mt-1 size-4 accent-olive" checked={pledge} onChange={(e) => setPledge(e.target.checked)} />
              <span className="text-[14px] font-semibold">{PLEDGE}</span>
            </label>
            {hasAlcoholTag && !base.adultOnly && (
              <p className="text-[13px] font-semibold text-tomato">술이 들어가는 단계가 있어요. 기본 정보에서 &apos;성인 전용&apos;을 켜 주세요.</p>
            )}
          </div>
        </Card>
      </fieldset>

      {safetyProblems.length > 0 && (
        <Notice tone="danger" title="안전 기준 때문에 검수를 요청할 수 없어요">
          <ul className="list-disc pl-5">{safetyProblems.map((p, i) => <li key={i}>{p}</li>)}</ul>
        </Notice>
      )}
      {problems.length > 0 && (
        <Notice tone="neutral" title="확인해 주세요">
          <ul className="list-disc pl-5">{problems.map((p, i) => <li key={i}>{p}</li>)}</ul>
        </Notice>
      )}
      {okMsg && <Notice tone="ok">{okMsg}</Notice>}

      {!locked && (
        <div className="sticky bottom-0 flex flex-wrap justify-end gap-2 border-t border-line bg-paper/95 py-3 backdrop-blur">
          <Button variant="outline" size="lg" onClick={onSave} busy={busy === "save"} disabled={busy !== null}>임시 저장</Button>
          <Button variant="primary" size="lg" onClick={onSubmit} busy={busy === "submit"} disabled={busy !== null}>검수 요청</Button>
        </div>
      )}
      <ConfirmDialog
        open={confirmSubmit}
        title="검수를 요청할까요?"
        confirmLabel="검수 요청"
        busy={busy === "submit"}
        onConfirm={doSubmit}
        onClose={() => setConfirmSubmit(false)}
        effects={[
          "지금 내용을 저장하고 운영팀에 검수를 보내요.",
          "검수가 끝날 때까지 고칠 수 없어요.",
          "승인되면 바로 공개되고, 반려되면 사유와 함께 알림이 가요.",
        ]}
      >
        <p><b>{base.title || "이름 없는 레시피"}</b></p>
      </ConfirmDialog>
    </div>
    </SplitLayout>
  );
}

/** 저장하면 서버가 재료 사전으로 계산하는 값(알레르기·식단·1인분 재료비·영양). 크리에이터가 직접 고치지 않는다. */
function DerivedPreview({ d }: { d?: RecipeDetail }) {
  if (!d) return null;
  const allergens = d.allergens ?? [];
  const diets = d.diets ?? [];
  const n = d.perServing;
  const has = allergens.length > 0 || diets.length > 0 || d.costPerServingKrw != null || !!n || !!d.course;
  return (
    <Card title="자동 계산 미리보기" desc="저장할 때마다 재료 이름·그램을 재료 사전과 맞춰 계산해요(추정). 재료 그램을 채우면 더 정확해져요.">
      {!has ? (
        <p className="text-[13px] text-muted">아직 계산된 값이 없어요. 재료에 그램을 넣고 임시 저장해 보세요.</p>
      ) : (
        <dl className="grid gap-3 text-[13px] sm:grid-cols-2">
          <div>
            <dt className="font-semibold text-muted">알레르기 유발 재료</dt>
            <dd className="mt-1 flex flex-wrap gap-1">{allergens.length ? allergens.map((a) => <Badge key={a}>{allergenLabel[a] ?? a}</Badge>) : <span className="text-muted">찾지 못했어요</span>}</dd>
          </div>
          <div>
            <dt className="font-semibold text-muted">맞는 식단</dt>
            <dd className="mt-1 flex flex-wrap gap-1">{diets.length ? diets.map((x) => <Badge key={x} tone="sage">{dietLabel[x] ?? x}</Badge>) : <span className="text-muted">판정 안 됨(사전에 없는 재료가 있으면 장담하지 않아요)</span>}</dd>
          </div>
          <div>
            <dt className="font-semibold text-muted">1인분 재료비(추정)</dt>
            <dd className="mt-1 font-semibold tabular-nums">{d.costPerServingKrw != null ? won(d.costPerServingKrw) : "–"}</dd>
          </div>
          <div>
            <dt className="font-semibold text-muted">식단 역할</dt>
            <dd className="mt-1">{d.course ? courseLabel[d.course] : "–"}</dd>
          </div>
          {n && (
            <div className="sm:col-span-2">
              <dt className="font-semibold text-muted">1인분 영양{d.nutritionAuto ? "(자동 계산 · 추정)" : ""}</dt>
              <dd className="mt-1 tabular-nums">{Math.round(n.kcal)}kcal · 탄수화물 {Math.round(n.carbs)}g · 단백질 {Math.round(n.protein)}g · 지방 {Math.round(n.fat)}g · 나트륨 {Math.round(n.sodiumMg)}mg</dd>
            </div>
          )}
        </dl>
      )}
    </Card>
  );
}

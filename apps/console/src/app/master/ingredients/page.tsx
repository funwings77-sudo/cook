"use client";
import { useEffect, useState } from "react";
import type { Allergen, Diet, IngredientGroup, IngredientInfo } from "@sotdam/shared";
import { Async, Badge, Button, Card, ConfirmDialog, Empty, Field, Notice, PageHeader, SplitLayout, cx } from "@/components/ui";
import { api, errorMessage, WEB_URL } from "@/lib/api";
import { ALLERGENS, allergenLabel, DIETS, dietLabel, ingredientGroupLabel, won } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";

const GROUPS = Object.keys(ingredientGroupLabel) as IngredientGroup[];
const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,78}$/;
const NUTRI = [["kcal", "열량(kcal)"], ["carbs", "탄수화물(g)"], ["protein", "단백질(g)"], ["fat", "지방(g)"], ["sodiumMg", "나트륨(mg)"]] as const;
type NutriKey = (typeof NUTRI)[number][0];
const LANG_HINT: Record<string, string> = { en: "영어", ja: "일본어", zh: "중국어", fr: "프랑스어", es: "스페인어", de: "독일어", it: "이탈리아어", vi: "베트남어", th: "태국어" };

type Form = {
  isNew: boolean; slug: string; name: string; group: IngredientGroup;
  aliases: { lang: string; names: string }[]; allergens: Allergen[]; diets: Diet[];
  per100g: Record<NutriKey, string>; price: string; units: { unit: string; grams: string }[];
  months: number[]; prep: string; storage: string;
  subs: { name: string; slug: string; ratio: string; note: string }[]; source: string;
};
const emptyNutri = (): Record<NutriKey, string> => ({ kcal: "", carbs: "", protein: "", fat: "", sodiumMg: "" });
const blank = (): Form => ({
  isNew: true, slug: "", name: "", group: "VEGETABLE", aliases: [{ lang: "en", names: "" }, { lang: "ja", names: "" }, { lang: "zh", names: "" }],
  allergens: [], diets: [], per100g: emptyNutri(), price: "", units: [{ unit: "개", grams: "" }], months: [], prep: "", storage: "",
  subs: [], source: "USDA FoodData Central(CC0)·식약처 식품영양성분DB 기준 근사값",
});
const toForm = (i: IngredientInfo): Form => ({
  isNew: false, slug: i.slug, name: i.name, group: i.group,
  aliases: Object.entries(i.aliases ?? {}).map(([lang, names]) => ({ lang, names: (names ?? []).join(", ") })),
  allergens: [...(i.allergens ?? [])], diets: [...(i.diets ?? [])],
  per100g: i.per100g ? { kcal: String(i.per100g.kcal), carbs: String(i.per100g.carbs), protein: String(i.per100g.protein), fat: String(i.per100g.fat), sodiumMg: String(i.per100g.sodiumMg) } : emptyNutri(),
  price: i.pricePer100gKrw != null ? String(i.pricePer100gKrw) : "",
  units: Object.entries(i.gramsPerUnit ?? {}).map(([unit, g]) => ({ unit, grams: String(g) })),
  months: [...(i.seasonMonths ?? [])], prep: (i.prep ?? []).join("\n"), storage: (i.storage ?? []).join("\n"),
  subs: (i.substitutes ?? []).map((s) => ({ name: s.name, slug: s.slug ?? "", ratio: s.ratio ?? "", note: s.note ?? "" })),
  source: i.source ?? "",
});
const lines = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);
const toggle = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

export default function IngredientsPage() {
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  useEffect(() => { const t = setTimeout(() => setQuery(q.trim()), 300); return () => clearTimeout(t); }, [q]);
  const list = useLoad(() => api.master.ingredients(query || undefined), [query]);
  const [f, setF] = useState<Form>();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [ok, setOk] = useState<string>();

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((p) => (p ? { ...p, [k]: v } : p));
  function open(form: Form) { setF(form); setError(undefined); setOk(undefined); }

  function build(): IngredientInfo | string {
    if (!f) return "재료를 골라 주세요.";
    const slug = f.slug.trim();
    if (!SLUG_RE.test(slug)) return "주소(slug)는 영문 소문자·숫자·-로 써 주세요. 예: tofu";
    if (!f.name.trim()) return "재료 이름을 써 주세요.";
    const nv = NUTRI.map(([k]) => f.per100g[k].trim());
    let per100g: IngredientInfo["per100g"];
    if (nv.some((v) => v !== "")) {
      if (nv.some((v) => v === "" || !(Number(v) >= 0))) return "영양(100g 기준)은 다섯 칸을 모두 0 이상 숫자로 채우거나 모두 비워 주세요.";
      per100g = { kcal: Number(nv[0]), carbs: Number(nv[1]), protein: Number(nv[2]), fat: Number(nv[3]), sodiumMg: Number(nv[4]) };
    }
    const price = f.price.trim() === "" ? undefined : Math.round(Number(f.price));
    if (price !== undefined && !(price >= 0)) return "100g당 가격은 0원 이상이에요.";
    const gramsPerUnit: Record<string, number> = {};
    for (const u of f.units) {
      if (!u.unit.trim()) continue;
      const g = Number(u.grams);
      if (!(g > 0)) return `'${u.unit}'의 그램을 0보다 큰 숫자로 써 주세요.`;
      gramsPerUnit[u.unit.trim()] = g;
    }
    const aliases: Record<string, string[]> = {};
    for (const a of f.aliases) {
      const names = a.names.split(",").map((x) => x.trim()).filter(Boolean);
      if (a.lang.trim() && names.length) aliases[a.lang.trim().toLowerCase()] = names;
    }
    return {
      slug, name: f.name.trim(), group: f.group, aliases, allergens: f.allergens, diets: f.diets, per100g, pricePer100gKrw: price,
      gramsPerUnit: Object.keys(gramsPerUnit).length ? gramsPerUnit : undefined,
      seasonMonths: [...f.months].sort((a, b) => a - b), prep: lines(f.prep), storage: lines(f.storage),
      substitutes: f.subs.filter((s) => s.name.trim()).map((s) => ({ name: s.name.trim(), slug: s.slug.trim() || undefined, ratio: s.ratio.trim(), note: s.note.trim() })),
      source: f.source.trim(),
    };
  }

  function ask() {
    setError(undefined); setOk(undefined);
    const b = build();
    if (typeof b === "string") { setError(b); return; }
    setConfirm(true);
  }

  async function save() {
    const b = build();
    if (typeof b === "string") { setError(b); setConfirm(false); return; }
    setBusy(true);
    try {
      const saved = await api.master.saveIngredient(b);
      list.setData((prev) => {
        const arr = prev ?? [];
        return arr.some((x) => x.slug === saved.slug) ? arr.map((x) => (x.slug === saved.slug ? saved : x)) : [saved, ...arr];
      });
      setF(toForm(saved));
      setOk("저장했어요. 이 재료를 쓰는 레시피의 알레르기·식단·재료비·영양도 다시 계산했어요.");
      setConfirm(false);
    } catch (e) { setError(errorMessage(e)); setConfirm(false); }
    finally { setBusy(false); }
  }

  const listPane = (
    <Card pad={false} title={list.data ? `재료 ${list.data.length}개` : "재료"}>
      <div className="p-3">
        <input className="input mb-2" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="이름·별칭 검색 (예: 두부, tofu)" aria-label="재료 검색" />
        <Async state={list} rows={6} empty={(d) => (d.length === 0 ? <Empty title={query ? "맞는 재료가 없어요" : "재료가 없어요"} /> : null)}>
          {(d) => (
            <ul className="max-h-[60vh] space-y-1 overflow-y-auto">
              {d.map((i) => {
                const active = f && !f.isNew && f.slug === i.slug;
                return (
                  <li key={i.slug}>
                    <button type="button" onClick={() => open(toForm(i))} aria-current={active || undefined}
                      className={cx("flex min-h-12 w-full items-center justify-between gap-2 rounded-[12px] border px-3 py-1.5 text-left", active ? "border-ink" : "border-transparent hover:bg-stone")}>
                      <span className="min-w-0">
                        <span className="block truncate text-[14px] font-semibold">{i.name}</span>
                        <span className="block truncate text-[12px] text-muted">{i.slug} · {ingredientGroupLabel[i.group] ?? i.group}</span>
                      </span>
                      {i.pricePer100gKrw != null && <span className="shrink-0 text-[12px] tabular-nums text-muted">{won(i.pricePer100gKrw)}/100g</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Async>
        <Button variant="outline" size="lg" className="mt-3 w-full" onClick={() => open(blank())}>+ 새 재료</Button>
      </div>
    </Card>
  );

  return (
    <>
      <PageHeader title="재료 사전" desc="손질·보관·제철·대체·영양·알레르기·다국어 이름을 관리해요. 저장하면 모든 레시피의 자동 계산 값이 다시 계산돼요." />
      <SplitLayout asideLabel="재료 목록" aside={listPane}>
        {!f ? (
          <div className="rounded-[18px] border border-dashed border-line px-6 py-14 text-center">
            <p className="font-serif text-[20px] font-bold">고칠 재료를 골라 주세요</p>
            <p className="mx-auto mt-1 max-w-md text-[14px] text-muted">오른쪽에서 검색하고 재료를 누르면 여기서 고쳐요.</p>
            <Button variant="primary" size="lg" className="mt-5" onClick={() => open(blank())}>새 재료</Button>
          </div>
        ) : (
          <div className="space-y-4">
            <Card title={f.isNew ? "새 재료" : f.name} desc={f.isNew ? undefined : `/ingredients/${f.slug}`}
              actions={!f.isNew ? <a className="text-[13px] font-semibold text-olive underline-offset-2 hover:underline" href={`${WEB_URL}/ingredients/${f.slug}`} target="_blank" rel="noreferrer">사용자 화면 ↗</a> : undefined}>
              <div className="grid gap-4 md:grid-cols-3">
                <Field label="주소(slug)" help={f.isNew ? "영문 소문자·숫자·-" : "바꿀 수 없어요"}>
                  <input className="input" value={f.slug} disabled={!f.isNew} onChange={(e) => set("slug", e.target.value.toLowerCase())} placeholder="tofu" />
                </Field>
                <Field label="한국어 이름"><input className="input" value={f.name} onChange={(e) => set("name", e.target.value)} placeholder="두부" /></Field>
                <Field label="분류">
                  <select className="input" value={f.group} onChange={(e) => set("group", e.target.value as IngredientGroup)}>
                    {GROUPS.map((g) => <option key={g} value={g}>{ingredientGroupLabel[g]}</option>)}
                  </select>
                </Field>
              </div>
            </Card>

            <Card title="다른 나라 이름" desc="검색어 'tofu', '豆腐'도 이 재료로 알아봐요. 이름은 쉼표로 나눠요.">
              <div className="space-y-2">
                {f.aliases.map((a, i) => (
                  <div key={i} className="grid grid-cols-[110px_1fr_auto] gap-2">
                    <input className="input" aria-label={`언어 ${i + 1}`} value={a.lang} placeholder="en" list="alias-langs"
                      onChange={(e) => set("aliases", f.aliases.map((x, j) => (j === i ? { ...x, lang: e.target.value } : x)))} />
                    <input className="input" aria-label={`${LANG_HINT[a.lang] ?? a.lang} 이름`} value={a.names} placeholder={LANG_HINT[a.lang] ? `${LANG_HINT[a.lang]} 이름` : "이름"}
                      onChange={(e) => set("aliases", f.aliases.map((x, j) => (j === i ? { ...x, names: e.target.value } : x)))} />
                    <button type="button" className="min-h-12 rounded-full px-3 text-muted hover:bg-stone" aria-label={`언어 ${i + 1} 삭제`} onClick={() => set("aliases", f.aliases.filter((_, j) => j !== i))}>✕</button>
                  </div>
                ))}
                <datalist id="alias-langs">{Object.keys(LANG_HINT).map((l) => <option key={l} value={l}>{LANG_HINT[l]}</option>)}</datalist>
                <Button variant="outline" className="min-h-12" onClick={() => set("aliases", [...f.aliases, { lang: "", names: "" }])}>+ 언어 추가</Button>
              </div>
            </Card>

            <Card title="알레르기 · 식단" desc="레시피 알레르기·식단 필터가 이 값으로 자동 판정돼요.">
              <span className="label">알레르기 (식약처 표시 대상 19종)</span>
              <div className="flex flex-wrap gap-1.5">
                {ALLERGENS.map((a) => {
                  const on = f.allergens.includes(a);
                  return <button key={a} type="button" aria-pressed={on} onClick={() => set("allergens", toggle(f.allergens, a))}
                    className={cx("min-h-12 rounded-full border px-3 text-[13px] font-semibold", on ? "border-ink bg-ink text-white" : "border-line bg-white")}>{allergenLabel[a]}</button>;
                })}
              </div>
              <span className="label mt-4">이 재료가 맞는 식단</span>
              <div className="flex flex-wrap gap-1.5">
                {DIETS.map((d) => {
                  const on = f.diets.includes(d);
                  return <button key={d} type="button" aria-pressed={on} onClick={() => set("diets", toggle(f.diets, d))}
                    className={cx("min-h-12 rounded-full border px-3 text-[13px] font-semibold", on ? "border-olive bg-olive text-white" : "border-line bg-white")}>{dietLabel[d]}</button>;
                })}
              </div>
            </Card>

            <Card title="영양 · 가격 · 계량" desc="영양은 100g 기준 근사값, 가격은 시장 평균가(추정)예요.">
              <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
                {NUTRI.map(([k, label]) => (
                  <Field key={k} label={label}>
                    <input className="input" type="number" min={0} step="any" value={f.per100g[k]} onChange={(e) => set("per100g", { ...f.per100g, [k]: e.target.value })} />
                  </Field>
                ))}
              </div>
              <div className="mt-4 grid gap-4 md:grid-cols-[200px_1fr]">
                <Field label="100g당 가격(원)"><input className="input" type="number" min={0} value={f.price} onChange={(e) => set("price", e.target.value)} /></Field>
                <div>
                  <span className="label">가정 계량 → 그램</span>
                  <div className="space-y-2">
                    {f.units.map((u, i) => (
                      <div key={i} className="grid grid-cols-[1fr_1fr_auto] gap-2">
                        <input className="input" aria-label={`단위 ${i + 1}`} placeholder="큰술" value={u.unit} onChange={(e) => set("units", f.units.map((x, j) => (j === i ? { ...x, unit: e.target.value } : x)))} />
                        <input className="input" aria-label={`단위 ${i + 1} 그램`} type="number" min={0} step="any" placeholder="그램" value={u.grams} onChange={(e) => set("units", f.units.map((x, j) => (j === i ? { ...x, grams: e.target.value } : x)))} />
                        <button type="button" className="min-h-12 rounded-full px-3 text-muted hover:bg-stone" aria-label={`단위 ${i + 1} 삭제`} onClick={() => set("units", f.units.filter((_, j) => j !== i))}>✕</button>
                      </div>
                    ))}
                    <Button variant="outline" className="min-h-12" onClick={() => set("units", [...f.units, { unit: "", grams: "" }])}>+ 단위 추가</Button>
                  </div>
                </div>
              </div>
            </Card>

            <Card title="제철 달">
              <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-12">
                {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => {
                  const on = f.months.includes(m);
                  return <button key={m} type="button" aria-pressed={on} onClick={() => set("months", toggle(f.months, m))}
                    className={cx("min-h-12 rounded-[12px] border text-[14px] font-semibold", on ? "border-olive bg-olive text-white" : "border-line bg-white")}>{m}월</button>;
                })}
              </div>
            </Card>

            <Card title="손질 · 보관" desc="한 줄에 한 단계, 쉬운 말로 직접 써 주세요.">
              <div className="grid gap-4 md:grid-cols-2">
                <Field label="손질법"><textarea className="input min-h-32" value={f.prep} onChange={(e) => set("prep", e.target.value)} /></Field>
                <Field label="보관법"><textarea className="input min-h-32" value={f.storage} onChange={(e) => set("storage", e.target.value)} /></Field>
              </div>
            </Card>

            <Card title="대체 재료">
              <div className="space-y-2">
                {f.subs.length === 0 && <p className="text-[13px] text-muted">아직 없어요.</p>}
                {f.subs.map((s, i) => (
                  <div key={i} className="grid gap-2 rounded-[12px] border border-line p-2 md:grid-cols-[1fr_0.8fr_1fr_1.4fr_auto] md:border-0 md:p-0">
                    <input className="input" aria-label={`대체 ${i + 1} 이름`} placeholder="이름" value={s.name} onChange={(e) => set("subs", f.subs.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
                    <input className="input" aria-label={`대체 ${i + 1} slug`} placeholder="slug(선택)" value={s.slug} onChange={(e) => set("subs", f.subs.map((x, j) => (j === i ? { ...x, slug: e.target.value.toLowerCase() } : x)))} />
                    <input className="input" aria-label={`대체 ${i + 1} 비율`} placeholder="1:1" value={s.ratio} onChange={(e) => set("subs", f.subs.map((x, j) => (j === i ? { ...x, ratio: e.target.value } : x)))} />
                    <input className="input" aria-label={`대체 ${i + 1} 메모`} placeholder="맛·식감 차이" value={s.note} onChange={(e) => set("subs", f.subs.map((x, j) => (j === i ? { ...x, note: e.target.value } : x)))} />
                    <button type="button" className="min-h-12 rounded-full px-3 text-muted hover:bg-stone" aria-label={`대체 ${i + 1} 삭제`} onClick={() => set("subs", f.subs.filter((_, j) => j !== i))}>✕</button>
                  </div>
                ))}
                <Button variant="outline" className="min-h-12" onClick={() => set("subs", [...f.subs, { name: "", slug: "", ratio: "1:1", note: "" }])}>+ 대체 재료 추가</Button>
              </div>
            </Card>

            <Card title="출처">
              <Field label="데이터 출처 표기" help="영양 수치의 근거(USDA FDC·식약처 DB 등)를 적어요.">
                <input className="input" value={f.source} onChange={(e) => set("source", e.target.value)} />
              </Field>
            </Card>

            {error && <Notice tone="neutral" title="확인해 주세요">{error}</Notice>}
            {ok && <Notice tone="ok">{ok}</Notice>}
            <div className="sticky bottom-0 flex flex-wrap items-center justify-end gap-2 border-t border-line bg-paper/95 py-3 backdrop-blur">
              {f.allergens.length > 0 && <Badge>알레르기 {f.allergens.length}</Badge>}
              <Button variant="ghost" size="lg" onClick={() => setF(undefined)} disabled={busy}>닫기</Button>
              <Button variant="primary" size="lg" onClick={ask} busy={busy}>저장</Button>
            </div>
          </div>
        )}
      </SplitLayout>

      <ConfirmDialog open={confirm} title="재료를 저장할까요?" confirmLabel="저장" busy={busy} onConfirm={save} onClose={() => setConfirm(false)}
        effects={[
          "재료 사전이 바로 바뀌고 사용자 화면(손질·보관·대체·영양)에 반영돼요.",
          "모든 레시피의 알레르기·식단·1인분 재료비·자동 영양을 다시 계산해요. 레시피가 많으면 몇 초 걸려요.",
          "크리에이터가 직접 적은 영양은 덮어쓰지 않아요.",
        ]}>
        <p><b>{f?.name}</b> ({f?.slug})</p>
      </ConfirmDialog>
    </>
  );
}

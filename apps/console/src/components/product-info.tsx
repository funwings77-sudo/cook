"use client";
import { useEffect, useState } from "react";
import type { Allergen, IngredientInfo, Product } from "@sotdam/shared";
import { api, errorMessage, fieldErrors } from "@/lib/api";
import { ALLERGENS, allergenLabel, won } from "@/lib/format";
import { Button, Field, Modal, Notice, cx } from "./ui";

const NUTRI = [["kcal", "열량(kcal)"], ["carbs", "탄수화물(g)"], ["protein", "단백질(g)"], ["fat", "지방(g)"], ["sodiumMg", "나트륨(mg)"]] as const;
type NutriKey = (typeof NUTRI)[number][0];

/** 100g당 가격(내용량을 알 때만) */
export function per100g(p: Pick<Product, "priceKrw" | "netGrams" | "unitPricePer100gKrw">): number | undefined {
  if (p.unitPricePer100gKrw != null) return p.unitPricePer100gKrw;
  return p.netGrams && p.netGrams > 0 ? Math.round((p.priceKrw * 100) / p.netGrams) : undefined;
}

/** 판매자 상품 정보 도구: 내용량 · 재료 사전 연결 · 100g 기준 영양 · 알레르기 · 원재료명 */
export function ProductInfoModal({ product, onClose, onSaved }: { product?: Product; onClose: () => void; onSaved: (p: Product) => void }) {
  const [netGrams, setNetGrams] = useState("");
  const [slug, setSlug] = useState("");
  const [slugName, setSlugName] = useState("");
  const [q, setQ] = useState("");
  const [results, setResults] = useState<IngredientInfo[]>();
  const [searching, setSearching] = useState(false);
  const [nutri, setNutri] = useState<Record<NutriKey, string>>({ kcal: "", carbs: "", protein: "", fat: "", sodiumMg: "" });
  const [allergens, setAllergens] = useState<Allergen[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [fe, setFe] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!product) return;
    setNetGrams(product.netGrams ? String(product.netGrams) : "");
    setSlug(product.ingredientSlug ?? ""); setSlugName(product.ingredientSlug ?? ""); setQ(""); setResults(undefined);
    const n = product.nutrition;
    setNutri({ kcal: n ? String(n.kcal) : "", carbs: n ? String(n.carbs) : "", protein: n ? String(n.protein) : "", fat: n ? String(n.fat) : "", sodiumMg: n ? String(n.sodiumMg) : "" });
    setAllergens(product.allergens ?? []);
    setText(product.ingredientsText ?? "");
    setError(undefined); setFe({});
  }, [product]);

  // 재료 사전 검색(입력을 멈추면)
  useEffect(() => {
    const term = q.trim();
    if (!term) { setResults(undefined); return; }
    let alive = true;
    setSearching(true);
    const t = window.setTimeout(() => {
      api.ingredients.search(term, 8)
        .then((r) => { if (alive) setResults(r); })
        .catch(() => { if (alive) setResults([]); })
        .finally(() => { if (alive) setSearching(false); });
    }, 300);
    return () => { alive = false; window.clearTimeout(t); };
  }, [q]);

  const grams = Number(netGrams);
  const gramsOk = netGrams.trim() === "" || (Number.isFinite(grams) && grams >= 1 && grams <= 1_000_000);
  const filled = NUTRI.filter(([k]) => nutri[k].trim() !== "").length;
  const nutriOk = filled === 0 || (filled === NUTRI.length && NUTRI.every(([k]) => Number(nutri[k]) >= 0));
  const preview = product && gramsOk && grams > 0 ? Math.round((product.priceKrw * 100) / grams) : undefined;

  async function save() {
    if (!product) return;
    setError(undefined); setFe({});
    if (!gramsOk) { setError("내용량은 1g~1,000kg 사이로 써 주세요."); return; }
    if (!nutriOk) { setError("영양은 다섯 칸을 모두 채우거나 모두 비워 주세요(0 이상)."); return; }
    setBusy(true);
    try {
      const p = await api.studio.updateProductInfo(product.id, {
        netGrams: netGrams.trim() ? Math.round(grams) : undefined,
        ingredientSlug: slug, // "" = 연결 끊기
        nutrition: filled ? { kcal: Number(nutri.kcal), carbs: Number(nutri.carbs), protein: Number(nutri.protein), fat: Number(nutri.fat), sodiumMg: Number(nutri.sodiumMg), per: "100g" } : undefined,
        allergens,
        ingredientsText: text.trim(),
      });
      onSaved(p);
    } catch (e) { setError(errorMessage(e)); setFe(fieldErrors(e)); }
    finally { setBusy(false); }
  }

  return (
    <Modal wide open={!!product} onClose={onClose} title={`상품 정보 · ${product?.title ?? ""}`} footer={<>
      <Button variant="ghost" onClick={onClose} disabled={busy}>취소</Button>
      <Button variant="dark" size="lg" onClick={save} busy={busy}>저장</Button>
    </>}>
      <div className="space-y-5">
        <p className="text-[13px] text-muted">레시피 재료와 이어지고, 같은 재료 상품끼리 100g당 가격으로 비교돼요. 표시 사항은 실제 포장과 같아야 해요.</p>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="내용량(g)" error={fe.netGrams} help={preview != null ? `100g당 ${won(preview)} · 판매가 ${won(product!.priceKrw)}` : "액체는 g으로 바꿔 적어 주세요(물 1ml ≈ 1g)."}>
            <input className="input" type="number" inputMode="numeric" min={1} value={netGrams} onChange={(e) => setNetGrams(e.target.value)} />
          </Field>
          <div>
            <span className="label">재료 사전 연결</span>
            {slug ? (
              <div className="flex min-h-12 items-center justify-between gap-2 rounded-[12px] border border-line px-3">
                <span className="text-[14px] font-semibold">{slugName || slug} <span className="text-[12px] font-normal text-muted">{slug}</span></span>
                <button type="button" className="min-h-10 rounded-full px-3 text-[13px] font-semibold text-muted hover:bg-stone" onClick={() => { setSlug(""); setSlugName(""); }}>연결 끊기</button>
              </div>
            ) : (
              <div className="relative">
                <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="예: 누룩, 두부, rice" aria-label="재료 사전 검색" />
                {q.trim() && (
                  <ul className="absolute z-10 mt-1 max-h-56 w-full overflow-y-auto rounded-[12px] border border-line bg-white p-1 shadow-lg" role="listbox">
                    {searching && !results ? <li className="px-3 py-2 text-[13px] text-muted">찾는 중…</li>
                      : results && results.length === 0 ? <li className="px-3 py-2 text-[13px] text-muted">사전에 없는 재료예요.</li>
                      : (results ?? []).map((r) => (
                        <li key={r.slug}>
                          <button type="button" role="option" aria-selected={false} className="flex min-h-12 w-full items-center justify-between rounded-[10px] px-3 text-left text-[14px] hover:bg-stone"
                            onClick={() => { setSlug(r.slug); setSlugName(r.name); setQ(""); if (!allergens.length && r.allergens.length) setAllergens(r.allergens); }}>
                            <span className="font-semibold">{r.name}</span><span className="text-[12px] text-muted">{r.slug}</span>
                          </button>
                        </li>
                      ))}
                  </ul>
                )}
              </div>
            )}
            <p className="help">연결하면 재료 사전 화면의 가격 비교에 나와요.</p>
          </div>
        </div>

        <fieldset>
          <legend className="label">영양 (100g 기준)</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {NUTRI.map(([k, label]) => (
              <Field key={k} label={<span className="text-[12px]">{label}</span>}>
                <input className="input" type="number" inputMode="decimal" min={0} step="0.1" value={nutri[k]} onChange={(e) => setNutri({ ...nutri, [k]: e.target.value })} />
              </Field>
            ))}
          </div>
          <p className="help">포장의 영양성분표를 100g 기준으로 옮겨 주세요. 모두 비우면 바꾸지 않아요.</p>
        </fieldset>

        <fieldset>
          <legend className="label">알레르기 유발 성분 (식약처 표시 대상 19종)</legend>
          <div className="flex flex-wrap gap-1.5">
            {ALLERGENS.map((a) => {
              const on = allergens.includes(a);
              return (
                <button key={a} type="button" aria-pressed={on} onClick={() => setAllergens(on ? allergens.filter((x) => x !== a) : [...allergens, a])}
                  className={cx("min-h-12 rounded-full border px-3 text-[13px] font-semibold", on ? "border-ink bg-ink text-white" : "border-line bg-white hover:bg-stone")}>
                  {allergenLabel[a]}
                </button>
              );
            })}
          </div>
        </fieldset>

        <Field label="원재료명" error={fe.ingredientsText} help="포장에 적힌 순서 그대로(2,000자까지).">
          <textarea className="input min-h-24" maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} placeholder="예: 쌀(국산) 70%, 누룩, 정제수" />
        </Field>
        {error && <Notice tone="neutral">{error}</Notice>}
      </div>
    </Modal>
  );
}

"use client";

import { useState } from "react";
import type { InventoryCategory, InventoryInput, InventoryItem, InventoryUseResult } from "@sotdam/shared";
import { t } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/hooks";
import { dateText } from "@/lib/format";
import { INVENTORY_CATEGORIES, INVENTORY_UNITS, inventoryCategoryLabel, unitLabel } from "@/lib/labels";
import { Chip, Field, PrimaryButton, Screen, SecondaryButton, inputCls } from "@/components/ui";
import { SplitView } from "@/components/SplitView";
import { Sheet } from "@/components/Sheet";
import { ConfirmCard, ResultCard } from "@/components/Cards";
import { EmptyState, ErrorState, LoginPrompt, Skeleton } from "@/components/states";
import { ActionError, PageHead, useAction, useToast } from "@/components/v3ui";
import { StatusPill } from "@/components/v4ui";
import { MinusIcon, PlusIcon } from "@/components/Icons";

const qtyText = (i: Pick<InventoryItem, "qty" | "unit">) => `${Number.isInteger(i.qty) ? i.qty : i.qty.toFixed(1)}${unitLabel[i.unit]}`;

export function InventoryClient() {
  const { user, ready } = useAuth();
  const q = useAsync(() => api.inventory.list(), [user?.id], ready && !!user);
  const [cat, setCat] = useState<InventoryCategory | null>(null);
  const [edit, setEdit] = useState<InventoryItem | "new" | null>(null);
  const [adjust, setAdjust] = useState<InventoryItem | null>(null);
  const toast = useToast();
  const items = q.data ?? [];
  const shown = cat ? items.filter((i) => i.category === cat) : items;
  const groups = INVENTORY_CATEGORIES.map((c) => ({ c, list: shown.filter((i) => i.category === c) })).filter((g) => g.list.length);
  const low = items.filter((i) => i.low).length;
  const expiring = items.filter((i) => i.expiringSoon).length;

  return (
    <Screen>
      <PageHead title={t("재료 재고")} back="/kitchen" soft={t("재료가 얼마나")} strong={t("남았는지 적어요")} sub={t("양조·제빵·발효 재료가 얼마나 남았는지 적어 둬요.")}
        action={user ? <SecondaryButton onClick={() => setEdit("new")}>{t("+ 재료 넣기")}</SecondaryButton> : undefined} />
      <div className="mt-5">
        {!ready ? <Skeleton className="h-40" />
          : !user ? <LoginPrompt what={t("재료 재고를 적어 둘 수 있어요")} next="/kitchen/inventory" />
          : (
            <SplitView paneLabel={t("재고 요약")} pane={<Pane items={items} low={low} expiring={expiring} onUsed={() => { q.reload(); toast.show(t("재고에서 뺐어요")); }} />}>
              <div className="flex flex-wrap gap-2">
                <Chip selected={cat === null} onClick={() => setCat(null)}>{t("모두")}</Chip>
                {INVENTORY_CATEGORIES.map((c) => <Chip key={c} selected={cat === c} onClick={() => setCat(c)}>{inventoryCategoryLabel[c]}</Chip>)}
              </div>
              <div className="mt-5">
                {q.loading ? <div className="space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-16" />)}</div>
                  : q.error ? <ErrorState error={q.error} onRetry={q.reload} />
                  : !shown.length ? (
                    <EmptyState emoji="🧂" title={cat ? t("{category} 재료가 없어요", { category: inventoryCategoryLabel[cat] }) : t("아직 적은 재료가 없어요")} body={t("누룩, 효모, 밀가루처럼 자주 쓰는 재료를 넣어 두면 부족할 때 알려 줘요.")}
                      action={<div className="w-64"><PrimaryButton onClick={() => setEdit("new")}>{t("재료 넣기")}</PrimaryButton></div>} />
                  ) : (
                    <div className="space-y-6">
                      {groups.map((g) => (
                        <section key={g.c} aria-label={inventoryCategoryLabel[g.c]}>
                          <h2 className="mb-2 text-[15px] font-bold text-muted">{inventoryCategoryLabel[g.c]} {g.list.length}</h2>
                          <ul className="divide-y divide-line card">
                            {g.list.map((i) => (
                              <li key={i.id} className="flex items-center gap-3 px-4 py-3">
                                <button type="button" onClick={() => setEdit(i)} className="min-h-12 min-w-0 flex-1 text-left">
                                  <span className="flex flex-wrap items-center gap-1.5">
                                    <span className="text-[16px] font-bold">{i.name}</span>
                                    {i.low && <StatusPill tone="dark">{t("부족")}</StatusPill>}
                                    {i.expiringSoon && <StatusPill tone="dark">{t("곧 기한")}</StatusPill>}
                                  </span>
                                  <span className="block text-[13px] text-muted">
                                    {[i.bestBefore && t("{date}까지", { date: dateText(i.bestBefore) }), i.lot && t("로트 {lot}", { lot: i.lot }), i.lowAt !== undefined && t("{amount} 아래면 알림", { amount: `${i.lowAt}${unitLabel[i.unit]}` })].filter(Boolean).join(", ") || t("눌러서 고치기")}
                                  </span>
                                </button>
                                <span className="shrink-0 text-[17px] font-extrabold">{qtyText(i)}</span>
                                <button type="button" onClick={() => setAdjust(i)} aria-label={t("{name} 수량 바꾸기", { name: i.name })} className="min-h-12 shrink-0 rounded-[15px] border border-line bg-white px-3 text-[14px] font-bold">±</button>
                              </li>
                            ))}
                          </ul>
                        </section>
                      ))}
                    </div>
                  )}
              </div>
            </SplitView>
          )}
      </div>
      <ItemSheet item={edit} onClose={() => setEdit(null)} onSaved={(msg) => { setEdit(null); q.reload(); toast.show(msg); }} />
      <AdjustSheet item={adjust} onClose={() => setAdjust(null)} onSaved={() => { setAdjust(null); q.reload(); toast.show(t("수량을 바꿨어요")); }} />
      {toast.node}
    </Screen>
  );
}

function Pane({ items, low, expiring, onUsed }: { items: InventoryItem[]; low: number; expiring: number; onUsed: () => void }) {
  return (
    <div className="space-y-5">
      <section className="card p-[18px]">
        <h2 className="font-extrabold">{t("한눈에")}</h2>
        <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
          <div><dt className="text-[13px] text-muted">{t("재료")}</dt><dd className="text-[22px] font-extrabold">{items.length}</dd></div>
          <div><dt className="text-[13px] text-muted">{t("부족")}</dt><dd className="text-[22px] font-extrabold">{low}</dd></div>
          <div><dt className="text-[13px] text-muted">{t("7일 안 기한")}</dt><dd className="text-[22px] font-extrabold">{expiring}</dd></div>
        </dl>
      </section>
      <UseForRecipe onUsed={onUsed} disabled={!items.length} />
    </div>
  );
}

/** 레시피만큼 빼기: 먼저 미리 보기(dryRun) → 확인 카드 → 실제로 빼기 */
function UseForRecipe({ onUsed, disabled }: { onUsed: () => void; disabled: boolean }) {
  const saved = useAsync(() => api.recipes.saved(), []);
  const [recipeId, setRecipeId] = useState<number | "">("");
  const [servings, setServings] = useState(2);
  const [preview, setPreview] = useState<InventoryUseResult | null>(null);
  const [result, setResult] = useState<InventoryUseResult | null>(null);
  const act = useAction();
  const recipe = saved.data?.find((r) => r.id === recipeId);

  async function dry() {
    if (!recipeId) return;
    setResult(null);
    const r = await act.run(() => api.inventory.useForRecipe({ recipeId, servings, dryRun: true }));
    if (r) setPreview(r);
  }
  async function apply() {
    if (!recipeId) return;
    const r = await act.run(() => api.inventory.useForRecipe({ recipeId, servings }));
    setPreview(null);
    if (r) { setResult(r); onUsed(); }
  }
  return (
    <section className="card p-[18px]">
      <h2 className="font-extrabold">{t("레시피만큼 빼기")}</h2>
      <p className="mt-1 text-[14px] text-muted">{t("만든 레시피의 재료만큼 재고에서 한 번에 빼요. 빼기 전에 무엇이 빠지는지 먼저 보여 드려요.")}</p>
      {saved.loading ? <Skeleton className="mt-3 h-12" />
        : saved.error ? <div className="mt-3"><ErrorState compact error={saved.error} onRetry={saved.reload} /></div>
        : !saved.data?.length ? <p className="mt-3 text-[14px]">{t("저장한 레시피가 없어요. 레시피를 저장하면 여기서 고를 수 있어요.")}</p>
        : (
          <div className="mt-3 space-y-3">
            <label className="block"><span className="mb-1 block text-[14px] font-bold">{t("레시피")}</span>
              <select value={recipeId} onChange={(e) => setRecipeId(e.target.value ? Number(e.target.value) : "")} className={`${inputCls} h-12`}>
                <option value="">{t("고르기")}</option>
                {saved.data.map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}
              </select>
            </label>
            <div className="flex items-center justify-between">
              <span className="text-[14px] font-bold">{t("인분")}</span>
              <span className="flex items-center rounded-[15px] border border-line bg-white">
                <button type="button" aria-label={t("1인분 줄이기")} disabled={servings <= 1} onClick={() => setServings((s) => s - 1)} className="flex h-12 w-12 items-center justify-center disabled:opacity-30"><MinusIcon size={18} /></button>
                <span className="w-8 text-center font-bold" aria-live="polite">{servings}</span>
                <button type="button" aria-label={t("1인분 늘리기")} disabled={servings >= 20} onClick={() => setServings((s) => s + 1)} className="flex h-12 w-12 items-center justify-center disabled:opacity-30"><PlusIcon size={18} /></button>
              </span>
            </div>
            <SecondaryButton onClick={dry} disabled={!recipeId || act.busy || disabled} className="w-full">{act.busy && !preview ? t("확인하는 중…") : t("무엇이 빠지는지 보기")}</SecondaryButton>
          </div>
        )}
      <ActionError className="mt-2" error={act.error} />
      {result && (
        <ResultCard className="mt-4" emoji="✅" title={t("재고에서 뺐어요")} summary={result.missing.length ? t("{n}가지를 뺐어요, {m}가지는 재고에 없었어요.", { n: result.used.length, m: result.missing.length }) : t("{n}가지를 뺐어요.", { n: result.used.length })} />
      )}
      <ConfirmCard open={!!preview} title={t("{title} {n}인분만큼 뺄까요?", { title: recipe?.title ?? t("레시피"), n: servings })} confirmLabel={t("재고에서 빼기")} accent={false} busy={act.busy}
        points={preview ? [
          ...(preview.used.length ? preview.used.map((u) => `${u.name} −${u.qty}${u.unit}`) : [t("재고와 맞는 재료가 없어요.")]),
          ...(preview.missing.length ? [t("재고에 없는 재료: {list}", { list: preview.missing.map((m) => `${m.name} ${m.needG}g`).join(", ") })] : []),
          t("재료 이름으로 맞춘 결과라 다를 수 있어요. 빼고 나서 ±로 고칠 수 있어요."),
        ] : []}
        onCancel={() => setPreview(null)} onConfirm={apply} />
    </section>
  );
}

const empty: InventoryInput = { name: "", category: "BREWING", qty: 0, unit: "g" };

function ItemSheet({ item, onClose, onSaved }: { item: InventoryItem | "new" | null; onClose: () => void; onSaved: (msg: string) => void }) {
  const open = item !== null;
  const base = item && item !== "new" ? item : null;
  return (
    <Sheet open={open} onClose={onClose} title={base ? t("재료 고치기") : t("재료 넣기")}>
      {open && <ItemForm key={base?.id ?? "new"} base={base} onSaved={onSaved} />}
    </Sheet>
  );
}

function ItemForm({ base, onSaved }: { base: InventoryItem | null; onSaved: (msg: string) => void }) {
  const [f, setF] = useState<InventoryInput>(base ? {
    name: base.name, ingredientSlug: base.ingredientSlug, category: base.category, qty: base.qty, unit: base.unit,
    lowAt: base.lowAt, bestBefore: base.bestBefore?.slice(0, 10), lot: base.lot, note: base.note,
  } : empty);
  const [qty, setQty] = useState(base ? String(base.qty) : "");
  const [lowAt, setLowAt] = useState(base?.lowAt !== undefined ? String(base.lowAt) : "");
  const [del, setDel] = useState(false);
  const act = useAction();
  const set = <K extends keyof InventoryInput>(k: K, v: InventoryInput[K]) => setF((x) => ({ ...x, [k]: v }));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const n = Number(qty);
    if (!f.name.trim()) { act.setError(new Error(t("이름을 적어 주세요."))); return; }
    if (!Number.isFinite(n) || n < 0) { act.setError(new Error(t("수량은 0 이상 숫자로 적어 주세요."))); return; }
    const body: InventoryInput = {
      ...f, name: f.name.trim(), qty: n, lowAt: lowAt.trim() ? Number(lowAt) : undefined,
      bestBefore: f.bestBefore || undefined, lot: f.lot?.trim() || undefined, note: f.note?.trim() || undefined,
    };
    const r = await act.run(() => (base ? api.inventory.update(base.id, body) : api.inventory.create(body)));
    if (r) onSaved(base ? t("고쳤어요") : t("넣었어요"));
  }
  async function remove() {
    if (!base) return;
    const r = await act.run(async () => { await api.inventory.remove(base.id); return true; });
    setDel(false);
    if (r) onSaved(t("지웠어요"));
  }
  return (
    <form onSubmit={save} className="space-y-3">
      <Field label={t("이름")}><input value={f.name} onChange={(e) => set("name", e.target.value)} maxLength={60} placeholder={t("예: 누룩, 맥주 효모, 강력분")} className={inputCls} /></Field>
      <Field label={t("분류")}>
        <select value={f.category} onChange={(e) => set("category", e.target.value as InventoryCategory)} className={inputCls}>
          {INVENTORY_CATEGORIES.map((c) => <option key={c} value={c}>{inventoryCategoryLabel[c]}</option>)}
        </select>
      </Field>
      <div className="grid grid-cols-[1fr_auto] gap-2">
        <Field label={t("수량")}><input value={qty} onChange={(e) => setQty(e.target.value)} inputMode="decimal" className={inputCls} /></Field>
        <Field label={t("단위")}>
          <select value={f.unit} onChange={(e) => set("unit", e.target.value as InventoryItem["unit"])} className={`${inputCls} w-24`}>
            {INVENTORY_UNITS.map((u) => <option key={u} value={u}>{unitLabel[u]}</option>)}
          </select>
        </Field>
      </div>
      <Field label={t("이만큼 아래면 알림(선택)")}><input value={lowAt} onChange={(e) => setLowAt(e.target.value)} inputMode="decimal" className={inputCls} /></Field>
      <Field label={t("유통기한(선택)")}><input type="date" value={f.bestBefore ?? ""} onChange={(e) => set("bestBefore", e.target.value)} className={inputCls} /></Field>
      <Field label={t("로트·메모(선택)")}>
        <div className="grid grid-cols-2 gap-2">
          <input value={f.lot ?? ""} onChange={(e) => set("lot", e.target.value)} placeholder={t("로트")} maxLength={40} className={inputCls} />
          <input value={f.note ?? ""} onChange={(e) => set("note", e.target.value)} placeholder={t("메모")} maxLength={100} className={inputCls} />
        </div>
      </Field>
      <PrimaryButton type="submit" disabled={act.busy}>{act.busy ? t("저장하는 중…") : t("저장")}</PrimaryButton>
      {base && <button type="button" onClick={() => setDel(true)} className="min-h-12 w-full rounded-[20px] font-bold text-muted">{t("이 재료 지우기")}</button>}
      <ActionError error={act.error} />
      <ConfirmCard open={del} title={t("이 재료를 지울까요?")} confirmLabel={t("지우기")} accent={false} busy={act.busy}
        points={[t("'{name}' 기록이 없어져요.", { name: base?.name }), t("되돌릴 수 없어요.")]} onCancel={() => setDel(false)} onConfirm={remove} />
    </form>
  );
}

function AdjustSheet({ item, onClose, onSaved }: { item: InventoryItem | null; onClose: () => void; onSaved: () => void }) {
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const act = useAction();
  async function go(sign: 1 | -1) {
    if (!item) return;
    const n = Number(amount);
    if (!Number.isFinite(n) || n <= 0) { act.setError(new Error(t("바꿀 양을 숫자로 적어 주세요."))); return; }
    const r = await act.run(() => api.inventory.adjust(item.id, sign * n, reason.trim() || undefined));
    if (r) { setAmount(""); setReason(""); onSaved(); }
  }
  return (
    <Sheet open={!!item} onClose={() => { act.clear(); onClose(); }} title={item ? t("{name} 수량 바꾸기", { name: item.name }) : t("수량 바꾸기")}>
      {item && (
        <div className="space-y-3">
          <p className="text-[15px]">{t("지금")} <b>{qtyText(item)}</b></p>
          <Field label={t("바꿀 양({unit})", { unit: unitLabel[item.unit] })}><input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" autoFocus className={inputCls} /></Field>
          <Field label={t("이유(선택)")}><input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={60} placeholder={t("예: 막걸리 빚기, 새로 삼")} className={inputCls} /></Field>
          <div className="grid grid-cols-2 gap-2">
            <SecondaryButton onClick={() => go(-1)} disabled={act.busy}>{t("− 썼어요")}</SecondaryButton>
            <SecondaryButton onClick={() => go(1)} disabled={act.busy}>{t("+ 채웠어요")}</SecondaryButton>
          </div>
          <ActionError error={act.error} />
        </div>
      )}
    </Sheet>
  );
}

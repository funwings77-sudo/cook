import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { t } from "@sotdam/shared";
import type { InventoryCategory, InventoryInput, InventoryItem, InventoryUseResult } from "@sotdam/shared";
import { api, errorMessage } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { dayLabel } from "@/lib/labels";
import { requireLogin, useUser } from "@/lib/session";
import { useAsync } from "@/lib/useAsync";
import { INVENTORY_CATEGORIES, INVENTORY_UNITS, inventoryCategoryLabel, unitLabel } from "@/lib/v4labels";
import { IconButton, PrimaryButton, SecondaryButton, TextButton } from "@/ui/Button";
import { Chip } from "@/ui/Chip";
import { ConfirmCard } from "@/ui/Confirm";
import { Field, NumField, num } from "@/ui/Field";
import { ResultCard } from "@/ui/ResultCard";
import { Screen, Section } from "@/ui/Screen";
import { Sheet } from "@/ui/Sheet";
import { EmptyState, ErrorState, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { radius, size, usePalette } from "@/ui/theme";
import { StatusPill } from "@/ui/V4";

/** 재료 재고: 양조·제빵·발효 재료의 남은 양과 기한. 레시피만큼 한 번에 빼기. */
export default function Inventory() {
  const p = usePalette();
  const user = useUser();
  const params = useLocalSearchParams<{ recipeId?: string }>();
  const [cat, setCat] = useState<InventoryCategory>();
  const res = useAsync(() => api.inventory.list(cat), [cat, user?.id], !!user);
  const [items, setItems] = useState<InventoryItem[]>([]);
  useEffect(() => setItems(res.data ?? []), [res.data]);
  const [edit, setEdit] = useState<InventoryItem | "new" | null>(null);
  const [adjust, setAdjust] = useState<InventoryItem | null>(null);
  const [useOpen, setUseOpen] = useState(!!params.recipeId);

  if (!user) {
    return (
      <Screen back title={t("재고")} headline={{ soft: t("오래 두고 쓰는"), strong: t("재료 재고") }}>
        <EmptyState icon="cube-outline" title={t("로그인하면 재고를 기록할 수 있어요")} action={<SecondaryButton label={t("로그인")} onPress={() => requireLogin(t("재고는 로그인하면 쓸 수 있어요."))} />} />
      </Screen>
    );
  }
  const low = items.filter((i) => i.low).length;
  const soon = items.filter((i) => i.expiringSoon).length;
  const upsert = (it: InventoryItem) => setItems((l) => (l.some((x) => x.id === it.id) ? l.map((x) => (x.id === it.id ? it : x)) : [it, ...l]));
  return (
    <Screen
      back
      title={t("재고")}
      headline={{ soft: t("오래 두고 쓰는"), strong: t("재료 재고") }}
      subtitle={t("누룩·몰트·밀가루처럼 오래 두고 쓰는 재료를 적어 둬요.")}
      onRefresh={res.reload}
      refreshing={false}
      footer={<PrimaryButton label={t("재료 더하기")} onPress={() => setEdit("new")} />}
    >
      <View style={styles.wrap}>
        <Chip label={t("모두")} selected={!cat} onPress={() => setCat(undefined)} />
        {INVENTORY_CATEGORIES.map((c) => (
          <Chip key={c} label={inventoryCategoryLabel[c]} selected={cat === c} onPress={() => setCat(cat === c ? undefined : c)} />
        ))}
      </View>
      {low || soon ? (
        <Text variant="bodyBold" accessibilityLiveRegion="polite">
          {[low ? t("부족 {n}개", { n: low }) : "", soon ? t("곧 기한 {n}개", { n: soon }) : ""].filter(Boolean).join(" · ")}
        </Text>
      ) : null}
      {res.loading && !res.data ? (
        <View style={{ gap: 8 }}>
          <Skeleton height={72} />
          <Skeleton height={72} />
        </View>
      ) : res.error ? (
        <ErrorState error={res.error} onRetry={res.reload} />
      ) : items.length ? (
        <View style={{ gap: 8 }}>
          {items.map((i) => (
            <Pressable
              key={i.id}
              onPress={() => setEdit(i)}
              accessibilityRole="button"
              accessibilityLabel={`${i.name}, ${i.qty}${unitLabel[i.unit]}${i.low ? `, ${t("부족")}` : ""}${i.expiringSoon ? `, ${t("곧 기한")}` : ""}. ${t("눌러서 고치기")}`}
              style={({ pressed }) => [styles.row, { borderColor: i.low || i.expiringSoon ? p.text : p.line, opacity: pressed ? 0.85 : 1 }]}
            >
              <View style={{ flex: 1, gap: 3 }}>
                <View style={styles.pills}>
                  <Text variant="bodyBold">{i.name}</Text>
                  {i.low ? <StatusPill label={t("부족")} tone="dark" /> : null}
                  {i.expiringSoon ? <StatusPill label={t("곧 기한")} tone="dark" /> : null}
                </View>
                <Text variant="caption" color={p.muted}>
                  {inventoryCategoryLabel[i.category]}
                  {i.bestBefore ? ` · ${t("{date}까지", { date: dayLabel(i.bestBefore, false) })}` : ""}
                  {i.lowAt !== undefined ? ` · ${t("{qty}{unit} 아래면 알림", { qty: i.lowAt, unit: unitLabel[i.unit] })}` : ""}
                  {i.lot ? ` · ${i.lot}` : ""}
                </Text>
              </View>
              <Text variant="h2">
                {i.qty}
                <Text variant="caption">{unitLabel[i.unit]}</Text>
              </Text>
              <IconButton icon="swap-vertical" label={t("{name} 양 바꾸기", { name: i.name })} onPress={() => setAdjust(i)} />
            </Pressable>
          ))}
        </View>
      ) : (
        <EmptyState icon="cube-outline" title={cat ? t("이 분류에 적은 재료가 없어요") : t("아직 적은 재료가 없어요")} body={t("남은 양과 기한을 적어 두면 부족하거나 기한이 다가올 때 알려 드려요.")} />
      )}

      <Section title={t("레시피만큼 빼기")}>
        <Text variant="body" color={p.muted}>
          {t("만든 레시피의 재료만큼 재고에서 한 번에 빼요. 빼기 전에 무엇이 빠지는지 먼저 보여 드려요.")}
        </Text>
        <SecondaryButton label={t("레시피 고르기")} icon="remove-circle-outline" onPress={() => setUseOpen(true)} disabled={!items.length && !res.loading} />
      </Section>

      <EditSheet item={edit} onClose={() => setEdit(null)} onSaved={upsert} onRemoved={(id) => setItems((l) => l.filter((x) => x.id !== id))} />
      <AdjustSheet item={adjust} onClose={() => setAdjust(null)} onDone={upsert} />
      <UseSheet visible={useOpen} initialRecipeId={params.recipeId ? Number(params.recipeId) : undefined} onClose={() => setUseOpen(false)} onUsed={res.reload} />
    </Screen>
  );
}

type Form = { name: string; category: InventoryCategory; qty: string; unit: InventoryItem["unit"]; lowAt: string; bestBefore: string; lot: string; note: string };
const EMPTY: Form = { name: "", category: "GENERAL", qty: "", unit: "g", lowAt: "", bestBefore: "", lot: "", note: "" };
const toForm = (i: InventoryItem): Form => ({
  name: i.name, category: i.category, qty: String(i.qty), unit: i.unit, lowAt: i.lowAt !== undefined ? String(i.lowAt) : "",
  bestBefore: i.bestBefore?.slice(0, 10) ?? "", lot: i.lot ?? "", note: i.note ?? "",
});
const validDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));

function EditSheet({ item, onClose, onSaved, onRemoved }: { item: InventoryItem | "new" | null; onClose: () => void; onSaved: (i: InventoryItem) => void; onRemoved: (id: number) => void }) {
  const p = usePalette();
  const [f, setF] = useState<Form>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [confirmDel, setConfirmDel] = useState(false);
  useEffect(() => {
    if (item) {
      setF(item === "new" ? EMPTY : toForm(item));
      setMsg(null);
      setConfirmDel(false);
    }
  }, [item]);
  const set = (patch: Partial<Form>) => setF((x) => ({ ...x, ...patch }));
  const dateOk = !f.bestBefore || validDate(f.bestBefore);
  const ok = f.name.trim() && num(f.qty) !== undefined && dateOk;
  const save = async () => {
    setBusy(true);
    setMsg(null);
    const b: InventoryInput = {
      name: f.name.trim(), category: f.category, qty: num(f.qty)!, unit: f.unit, lowAt: num(f.lowAt),
      bestBefore: f.bestBefore || undefined, lot: f.lot.trim() || undefined, note: f.note.trim() || undefined,
      ingredientSlug: item && item !== "new" ? item.ingredientSlug : undefined,
    };
    try {
      onSaved(item && item !== "new" ? await api.inventory.update(item.id, b) : await api.inventory.create(b));
      haptic.success();
      onClose();
    } catch (e) {
      setMsg(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!item || item === "new") return;
    setBusy(true);
    try {
      await api.inventory.remove(item.id);
      onRemoved(item.id);
      onClose();
    } catch (e) {
      setMsg(errorMessage(e));
      setConfirmDel(false);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet visible={!!item} onClose={onClose}>
      {confirmDel && item && item !== "new" ? (
        <ConfirmCard title={t("{name}을(를) 지울까요?", { name: item.name })} points={[t("재고 목록에서 사라져요."), t("되돌릴 수 없어요.")]} confirmLabel={t("지우기")} busy={busy} onConfirm={remove} onCancel={() => setConfirmDel(false)} />
      ) : (
        <>
          <Text variant="h2">{item === "new" ? t("재료 더하기") : t("재료 고치기")}</Text>
          <ScrollView style={{ maxHeight: 460 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12 }}>
            <Field label={t("이름")} value={f.name} onChangeText={(v) => set({ name: v })} placeholder={t("예: 쌀누룩")} maxLength={60} />
            <View style={styles.wrap}>
              {INVENTORY_CATEGORIES.map((c) => (
                <Chip key={c} label={inventoryCategoryLabel[c]} selected={f.category === c} onPress={() => set({ category: c })} />
              ))}
            </View>
            <NumField label={t("남은 양")} value={f.qty} onChange={(v) => set({ qty: v })} />
            <View style={styles.wrap}>
              {INVENTORY_UNITS.map((u) => (
                <Chip key={u} label={unitLabel[u]} selected={f.unit === u} onPress={() => set({ unit: u })} />
              ))}
            </View>
            <NumField label={t("이만큼 아래면 알림 (안 써도 돼요)")} value={f.lowAt} onChange={(v) => set({ lowAt: v })} />
            <Field label={t("기한 (안 써도 돼요)")} value={f.bestBefore} onChangeText={(v) => set({ bestBefore: v.replace(/[^0-9-]/g, "") })} placeholder="2027-03-01" keyboardType="numbers-and-punctuation" maxLength={10} hint={dateOk ? t("기한 7일 전부터 '곧 기한'으로 보여요.") : t("날짜를 2027-03-01처럼 적어 주세요.")} />
            <Field label={t("로트·구입처 메모 (안 써도 돼요)")} value={f.lot} onChangeText={(v) => set({ lot: v })} maxLength={60} />
            <Field label={t("메모 (안 써도 돼요)")} value={f.note} onChangeText={(v) => set({ note: v })} multiline style={{ minHeight: 80 }} maxLength={300} />
            {msg ? (
              <Text variant="body" accessibilityRole="alert">
                {msg}
              </Text>
            ) : null}
            {item && item !== "new" ? <TextButton label={t("이 재료 지우기")} color={p.text} onPress={() => setConfirmDel(true)} /> : null}
          </ScrollView>
          <PrimaryButton label={t("저장")} onPress={save} loading={busy} disabled={!ok} />
        </>
      )}
    </Sheet>
  );
}

function AdjustSheet({ item, onClose, onDone }: { item: InventoryItem | null; onClose: () => void; onDone: (i: InventoryItem) => void }) {
  const p = usePalette();
  const [amount, setAmount] = useState("");
  const [sign, setSign] = useState<1 | -1>(-1);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    if (item) {
      setAmount("");
      setSign(-1);
      setReason("");
      setMsg(null);
    }
  }, [item]);
  const n = num(amount);
  const send = async () => {
    if (!item || !n) return;
    setBusy(true);
    setMsg(null);
    try {
      onDone(await api.inventory.adjust(item.id, sign * n, reason.trim() || undefined));
      haptic.tap();
      onClose();
    } catch (e) {
      setMsg(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet visible={!!item} onClose={onClose}>
      {item ? (
        <>
          <Text variant="h2">{t("{name} 양 바꾸기", { name: item.name })}</Text>
          <Text variant="body" color={p.muted}>
            {t("지금 {qty}{unit}", { qty: item.qty, unit: unitLabel[item.unit] })}
          </Text>
          <View style={styles.wrap}>
            <Chip label={t("썼어요 (빼기)")} selected={sign === -1} onPress={() => setSign(-1)} />
            <Chip label={t("샀어요 (더하기)")} selected={sign === 1} onPress={() => setSign(1)} />
          </View>
          <NumField label={t("얼마나 ({unit})", { unit: unitLabel[item.unit] })} value={amount} onChange={setAmount} />
          <Field label={t("이유 (안 써도 돼요)")} value={reason} onChangeText={setReason} placeholder={t("예: 막걸리 담금")} maxLength={60} />
          {n ? (
            <Text variant="bodyBold">
              {t("바꾼 뒤 {qty}{unit}", { qty: Math.max(0, Math.round((item.qty + sign * n) * 100) / 100), unit: unitLabel[item.unit] })}
            </Text>
          ) : null}
          {msg ? (
            <Text variant="body" accessibilityRole="alert">
              {msg}
            </Text>
          ) : null}
          <PrimaryButton label={t("바꾸기")} onPress={send} loading={busy} disabled={!n} />
        </>
      ) : null}
    </Sheet>
  );
}

function UseSheet({ visible, initialRecipeId, onClose, onUsed }: { visible: boolean; initialRecipeId?: number; onClose: () => void; onUsed: () => void }) {
  const p = usePalette();
  const saved = useAsync(() => api.recipes.saved(), [visible], visible);
  const [recipeId, setRecipeId] = useState<number | undefined>(initialRecipeId);
  const [servings, setServings] = useState(2);
  const [preview, setPreview] = useState<InventoryUseResult | null>(null);
  const [result, setResult] = useState<InventoryUseResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    if (visible) {
      setPreview(null);
      setResult(null);
      setMsg(null);
    }
  }, [visible]);
  const run = async (dryRun: boolean) => {
    if (!recipeId) return;
    setBusy(true);
    setMsg(null);
    try {
      const r = await api.inventory.useForRecipe({ recipeId, servings, dryRun });
      if (dryRun) setPreview(r);
      else {
        setPreview(null);
        setResult(r);
        haptic.success();
        onUsed();
      }
    } catch (e) {
      setMsg(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const recipes = saved.data ?? [];
  const title = recipes.find((r) => r.id === recipeId)?.title ?? (recipeId ? t("고른 레시피") : "");
  return (
    <Sheet visible={visible} onClose={onClose}>
      {preview ? (
        <ConfirmCard
          title={t("이만큼 뺄까요?")}
          points={[
            `${title} · ${t("{n}인분", { n: servings })}`,
            ...(preview.used.length ? preview.used.map((u) => `${u.name} −${u.qty}${u.unit}`) : [t("재고에서 뺄 재료가 없어요.")]),
            ...(preview.missing.length ? [t("재고에 없는 재료: {names}", { names: preview.missing.map((m) => m.name).join(", ") })] : []),
          ]}
          confirmLabel={t("재고에서 빼기")}
          busy={busy}
          note={msg}
          onConfirm={() => run(false)}
          onCancel={() => setPreview(null)}
        />
      ) : result ? (
        <>
          <ResultCard
            icon="checkmark-circle-outline"
            title={t("재고에서 뺐어요")}
            summary={result.used.length ? result.used.map((u) => `${u.name} −${u.qty}${u.unit}`).join(" · ") : t("뺀 재료가 없어요.")}
          >
            {result.missing.length ? (
              <Text variant="caption" color={p.muted}>
                {t("재고에 없던 재료: {names}", { names: result.missing.map((m) => `${m.name}(${m.needG}g)`).join(", ") })}
              </Text>
            ) : null}
          </ResultCard>
          <SecondaryButton label={t("닫기")} onPress={onClose} />
        </>
      ) : (
        <>
          <Text variant="h2">{t("레시피만큼 빼기")}</Text>
          <Text variant="caption" color={p.muted}>
            {t("저장한 레시피 중에서 골라요.")}
          </Text>
          <ScrollView style={{ maxHeight: 280 }} contentContainerStyle={{ gap: 8 }}>
            {saved.loading ? (
              <Skeleton height={48} />
            ) : saved.error ? (
              <ErrorState error={saved.error} onRetry={saved.reload} compact />
            ) : recipes.length ? (
              <View style={styles.wrap}>
                {recipes.map((r) => (
                  <Chip key={r.id} label={r.title} selected={recipeId === r.id} onPress={() => setRecipeId(r.id)} />
                ))}
              </View>
            ) : initialRecipeId ? (
              <Text variant="body">{t("레시피 화면에서 고른 레시피로 빼요.")}</Text>
            ) : (
              <Text variant="body" color={p.muted}>
                {t("저장한 레시피가 없어요. 레시피에서 책갈피를 누르면 여기서 고를 수 있어요.")}
              </Text>
            )}
          </ScrollView>
          <View style={styles.stepper}>
            <Text variant="bodyBold" style={{ flex: 1 }}>
              {t("인분")}
            </Text>
            <IconButton icon="remove" label={t("인분 줄이기")} onPress={() => setServings((s) => Math.max(1, s - 1))} />
            <Text variant="bodyBold" style={{ width: 40, textAlign: "center" }}>
              {servings}
            </Text>
            <IconButton icon="add" label={t("인분 늘리기")} onPress={() => setServings((s) => Math.min(20, s + 1))} />
          </View>
          {msg ? (
            <Text variant="body" accessibilityRole="alert">
              {msg}
            </Text>
          ) : null}
          <PrimaryButton label={t("무엇이 빠지는지 보기")} onPress={() => run(true)} loading={busy} disabled={!recipeId} />
        </>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  pills: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1, borderRadius: radius.card, padding: 12, minHeight: size.buttonH },
  stepper: { flexDirection: "row", alignItems: "center", gap: 8 },
});

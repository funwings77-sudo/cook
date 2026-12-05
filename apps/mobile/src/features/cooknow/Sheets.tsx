import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Switch, View } from "react-native";
import type { PantryEntry, PantryZone } from "@sotdam/shared";
import { haptic } from "@/lib/haptics";
import { ALLERGENS, allergenLabel, DIETS, dietLabel } from "@/lib/labels";
import { addDays, daysLeft, ZONES, type CookNowOptions } from "@/lib/pantryEntries";
import { IconButton, PrimaryButton, SecondaryButton } from "@/ui/Button";
import { Chip } from "@/ui/Chip";
import { Field, NumField, num } from "@/ui/Field";
import { Sheet } from "@/ui/Sheet";
import { Text } from "@/ui/Text";
import { usePalette } from "@/ui/theme";

const UNITS: NonNullable<PantryEntry["unit"]>[] = ["개", "g", "kg", "ml", "L", "모", "대", "쪽", "줌", "컵", "큰술", "작은술"];

export function dueLabel(n: number | undefined): string | undefined {
  if (n === undefined) return undefined;
  if (n < 0) return `기한 ${-n}일 지남`;
  if (n === 0) return "오늘까지";
  return `D-${n}`;
}

/** 재료 하나 고치기: 양·단위, 기한, 두는 곳, 빼기. */
export function ItemSheet({
  entry,
  onClose,
  onSave,
  onRemove,
}: {
  entry: PantryEntry | null;
  onClose: () => void;
  onSave: (patch: Partial<PantryEntry>) => void;
  onRemove: () => void;
}) {
  const p = usePalette();
  const [qty, setQty] = useState("");
  const [unit, setUnit] = useState<PantryEntry["unit"]>();
  const [due, setDue] = useState("");
  const [zone, setZone] = useState<PantryZone>("FRIDGE");
  useEffect(() => {
    if (!entry) return;
    setQty(entry.qty != null ? String(entry.qty) : "");
    setUnit(entry.unit);
    setDue(entry.bestBefore ?? "");
    setZone(entry.zone);
  }, [entry]);

  const dueOk = due === "" || daysLeft(due) !== undefined;
  const left = daysLeft(due);
  const save = () => {
    if (!dueOk) return;
    const q = num(qty);
    onSave({ qty: q, unit: q != null ? unit ?? "개" : undefined, bestBefore: due || undefined, zone });
    onClose();
  };

  return (
    <Sheet visible={!!entry} onClose={onClose}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
        <Text variant="h2" accessibilityRole="header">
          {entry?.name}
        </Text>
        <NumField label="양 (적으면 양이 충분한지까지 봐요)" value={qty} onChange={setQty} placeholder="예: 2" />
        <View style={styles.wrap}>
          {UNITS.map((u) => (
            <Chip key={u} label={u} selected={unit === u} onPress={() => setUnit(unit === u ? undefined : u)} />
          ))}
        </View>

        <Field
          label="기한 (YYYY-MM-DD)"
          value={due}
          onChangeText={(t) => setDue(t.replace(/[^0-9-]/g, "").slice(0, 10))}
          placeholder="예: 2026-12-10"
          keyboardType="numbers-and-punctuation"
          hint={!dueOk ? "날짜를 2026-12-10처럼 적어 주세요." : left !== undefined ? dueLabel(left) : "비워 두면 기한을 보지 않아요."}
        />
        <View style={styles.stepRow}>
          <IconButton icon="remove" label="기한 하루 앞당기기" onPress={() => setDue(addDays(due || undefined, -1))} />
          <Chip label="오늘" onPress={() => setDue(addDays(undefined, 0))} />
          <Chip label="3일 뒤" onPress={() => setDue(addDays(undefined, 3))} />
          <Chip label="1주 뒤" onPress={() => setDue(addDays(undefined, 7))} />
          <IconButton icon="add" label="기한 하루 늦추기" onPress={() => setDue(addDays(due || undefined, 1))} />
        </View>
        {due ? <SecondaryButton label="기한 지우기" icon="close" onPress={() => setDue("")} /> : null}

        <Text variant="bodyBold">두는 곳</Text>
        <View style={styles.wrap}>
          {ZONES.map((z) => (
            <Chip key={z.key} label={z.label} selected={zone === z.key} onPress={() => setZone(z.key)} />
          ))}
        </View>

        <PrimaryButton label="저장" onPress={save} disabled={!dueOk} />
        <SecondaryButton
          label="이 재료 빼기"
          icon="trash-outline"
          onPress={() => {
            haptic.tap();
            onRemove();
            onClose();
          }}
        />
        <Text variant="caption" color={p.muted}>
          양과 기한은 적지 않아도 돼요.
        </Text>
      </ScrollView>
    </Sheet>
  );
}

/** 자세히: 인원·시간·대체 재료·빠져도 되는 수·뺄 재료·알레르기/식단·재고 포함. */
export function OptionsSheet({
  visible,
  onClose,
  value,
  onChange,
  loggedIn,
}: {
  visible: boolean;
  onClose: () => void;
  value: CookNowOptions;
  onChange: (v: CookNowOptions) => void;
  loggedIn: boolean;
}) {
  const p = usePalette();
  const [o, setO] = useState(value);
  const [ex, setEx] = useState("");
  useEffect(() => {
    if (visible) setO(value);
  }, [visible, value]);
  const toggle = <T,>(l: T[], v: T) => (l.includes(v) ? l.filter((x) => x !== v) : [...l, v]);
  const addExclude = () => {
    const parts = ex.split(/[,\n]/).map((s) => s.trim()).filter(Boolean);
    if (parts.length) setO({ ...o, exclude: Array.from(new Set([...o.exclude, ...parts])) });
    setEx("");
  };

  return (
    <Sheet visible={visible} onClose={onClose}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
        <Text variant="h2" accessibilityRole="header">
          자세히
        </Text>

        <Text variant="bodyBold">인원</Text>
        <View style={styles.wrap}>
          {[undefined, 1, 2, 3, 4, 6].map((n) => (
            <Chip key={String(n)} label={n ? `${n}인분` : "레시피대로"} selected={o.servings === n} onPress={() => setO({ ...o, servings: n })} />
          ))}
        </View>

        <Text variant="bodyBold">최대 시간</Text>
        <View style={styles.wrap}>
          {[undefined, 15, 30, 60].map((n) => (
            <Chip key={String(n)} label={n ? `${n}분 안에` : "상관없이"} selected={o.maxMinutes === n} onPress={() => setO({ ...o, maxMinutes: n })} />
          ))}
        </View>

        <SwitchRow label="대체 재료 허용" sub="생크림 대신 우유+버터처럼 바꿔 쓸 수 있으면 맞춘 걸로 봐요" value={o.allowSubstitutes} onChange={(v) => setO({ ...o, allowSubstitutes: v })} />

        <Text variant="bodyBold">빠져도 되는 재료 수</Text>
        <View style={styles.wrap}>
          {[1, 2, 3, 4, 5].map((n) => (
            <Chip key={n} label={`${n}개`} selected={o.maxMissing === n} onPress={() => setO({ ...o, maxMissing: n })} />
          ))}
        </View>
        <Text variant="caption" color={p.muted}>
          주재료는 다 있고 이만큼만 사면 되는 요리를 ‘1~2개만 있으면’ 묶음에 보여 줘요.
        </Text>

        <Field label="뺄 재료 (쉼표로 여러 개)" value={ex} onChangeText={setEx} onSubmitEditing={addExclude} returnKeyType="done" placeholder="예: 오이, 고수" />
        {o.exclude.length ? (
          <View style={styles.wrap}>
            {o.exclude.map((n) => (
              <Chip key={n} label={`${n} ✕`} selected onPress={() => setO({ ...o, exclude: o.exclude.filter((x) => x !== n) })} />
            ))}
          </View>
        ) : null}

        <Text variant="bodyBold">식단</Text>
        <View style={styles.wrap}>
          {DIETS.map((d) => (
            <Chip key={d} label={dietLabel[d]} check selected={o.diets.includes(d)} onPress={() => setO({ ...o, diets: toggle(o.diets, d) })} />
          ))}
        </View>
        <Text variant="bodyBold">알레르기 (빼고 보기)</Text>
        <View style={styles.wrap}>
          {ALLERGENS.map((a) => (
            <Chip key={a} label={allergenLabel[a]} check selected={o.allergenFree.includes(a)} onPress={() => setO({ ...o, allergenFree: toggle(o.allergenFree, a) })} />
          ))}
        </View>

        {loggedIn ? (
          <SwitchRow label="재고 포함" sub="'재고'에 적어 둔 재료도 가진 걸로 봐요" value={o.includeInventory} onChange={(v) => setO({ ...o, includeInventory: v })} />
        ) : null}

        <PrimaryButton
          label="이대로 보기"
          onPress={() => {
            onChange(o);
            onClose();
          }}
        />
      </ScrollView>
    </Sheet>
  );
}

export function SwitchRow({ label, sub, value, onChange }: { label: string; sub?: string; value: boolean; onChange: (v: boolean) => void }) {
  const p = usePalette();
  return (
    <View style={styles.switchRow}>
      <View style={{ flex: 1 }}>
        <Text variant="bodyBold">{label}</Text>
        {sub ? (
          <Text variant="caption" color={p.muted}>
            {sub}
          </Text>
        ) : null}
      </View>
      <Switch value={value} onValueChange={onChange} accessibilityLabel={label} trackColor={{ true: p.sage, false: p.divider }} />
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: 12, paddingBottom: 12 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  stepRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" },
  switchRow: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56 },
});

import { useState, type ReactNode } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { Switch } from "@/ui/Switch";
import { router } from "expo-router";
import { Ionicons } from "@/ui/Icon";
import { t, tk, won, type Allergen, type Diet, type MealPlan, type MealSlot, type MealSuggestRequest } from "@sotdam/shared";
import { api, errorKind, errorMessage } from "@/lib/api";
import { ALLERGENS, allergenLabel, DIETS, dietLabel, MEAL_SLOTS, mealSlotLabel } from "@/lib/labels";
import { IconButton, PrimaryButton, TextButton } from "@/ui/Button";
import { Chip } from "@/ui/Chip";
import { Sheet } from "@/ui/Sheet";
import { Text } from "@/ui/Text";
import { glass, radius, size, usePalette } from "@/ui/theme";

/** 식단 제안 시트: 차림·인원·끼니·예산·시간·식단·알레르기 → /me/meal-plan/suggest(FREE 1일, 구독 7일). */
const STYLES: { v: NonNullable<MealSuggestRequest["style"]>; label: string }[] = [
  { v: "KOREAN_SET", label: tk("밥·국·반찬") },
  { v: "ONE_DISH", label: tk("한 그릇") },
  { v: "MIXED", label: tk("섞어서") },
];
const BUDGETS = [3000, 5000, 8000];
const TIMES = [15, 30, 60];
const toggle = <T,>(l: T[], v: T) => (l.includes(v) ? l.filter((x) => x !== v) : [...l, v]);

export function SuggestSheet({ visible, week, paid, onClose, onDone }: { visible: boolean; week: string; paid: boolean; onClose: () => void; onDone: (p: MealPlan, requestedDays: number) => void }) {
  const p = usePalette();
  const [style, setStyle] = useState<NonNullable<MealSuggestRequest["style"]>>("KOREAN_SET");
  const [people, setPeople] = useState(2);
  const [budget, setBudget] = useState<number>();
  const [maxMinutes, setMaxMinutes] = useState<number>();
  const [slots, setSlots] = useState<MealSlot[]>(["DINNER"]);
  const [diets, setDiets] = useState<Diet[]>([]);
  const [allergens, setAllergens] = useState<Allergen[]>([]);
  const [usePantry, setUsePantry] = useState(true);
  const [replace, setReplace] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const days = paid ? 7 : 1;

  const go = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const plan = await api.mealPlan.suggest({ weekStart: week, days, slots, people, maxMinutes, budgetPerMealKrw: budget, diets, allergenFree: allergens, usePantry, replace, style });
      onDone(plan, days);
    } catch (e) {
      if (errorKind(e) === "plan") {
        onClose();
        router.push({ pathname: "/paywall", params: { reason: "mealplan" } });
      } else setMsg(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet visible={visible} onClose={onClose}>
      <Text variant="h2">{t("식단 제안")}</Text>
      <ScrollView style={{ maxHeight: 480 }} contentContainerStyle={{ gap: 14 }}>
        <Group title={t("차림")}>
          {STYLES.map((s) => (
            <Chip key={s.v} label={t(s.label)} selected={style === s.v} onPress={() => setStyle(s.v)} />
          ))}
        </Group>
        <View style={styles.rowBetween}>
          <Text variant="bodyBold">{t("인원")}</Text>
          <View style={styles.stepper}>
            <IconButton icon="remove" label={t("한 명 줄이기")} onPress={() => setPeople((n) => Math.max(1, n - 1))} />
            <Text variant="h2" accessibilityLabel={t("{n}명", { n: people })}>
              {t("{n}명", { n: people })}
            </Text>
            <IconButton icon="add" label={t("한 명 늘리기")} onPress={() => setPeople((n) => Math.min(12, n + 1))} />
          </View>
        </View>
        <Group title={t("끼니")}>
          {MEAL_SLOTS.map((s) => (
            <Chip key={s} label={mealSlotLabel[s]} selected={slots.includes(s)} onPress={() => setSlots((l) => (l.includes(s) && l.length === 1 ? l : toggle(l, s)))} check />
          ))}
        </Group>
        <Group title={t("한 끼 예산")}>
          {BUDGETS.map((b) => (
            <Chip key={b} label={t("{price} 안", { price: won(b) })} selected={budget === b} onPress={() => setBudget(budget === b ? undefined : b)} />
          ))}
        </Group>
        <Group title={t("시간")}>
          {TIMES.map((tm) => (
            <Chip key={tm} label={tm === 60 ? t("1시간 안") : t("{n}분 안", { n: tm })} selected={maxMinutes === tm} onPress={() => setMaxMinutes(maxMinutes === tm ? undefined : tm)} />
          ))}
        </Group>
        <Group title={t("식단")}>
          {DIETS.map((d) => (
            <Chip key={d} label={dietLabel[d]} selected={diets.includes(d)} onPress={() => setDiets((l) => toggle(l, d))} />
          ))}
        </Group>
        <Group title={t("알레르기 없이")}>
          {ALLERGENS.map((a) => (
            <Chip key={a} label={allergenLabel[a]} selected={allergens.includes(a)} onPress={() => setAllergens((l) => toggle(l, a))} />
          ))}
        </Group>
        <SwitchRow label={t("냉장고 재료 먼저 쓰기")} value={usePantry} onChange={setUsePantry} />
        <SwitchRow label={t("이미 있는 끼니도 바꾸기")} value={replace} onChange={setReplace} />
        {!paid ? (
          <View style={[styles.note, glass(p)]}>
            <Ionicons name="information-circle-outline" size={18} color={p.muted} />
            <Text variant="caption" color={p.muted} style={{ flex: 1 }}>
              {t("무료로는 하루치를 채워요. 일주일을 한 번에 채우려면 구독해요.")}
            </Text>
          </View>
        ) : null}
        {msg ? (
          <Text variant="body" color={p.muted} accessibilityRole="alert">
            {msg}
          </Text>
        ) : null}
      </ScrollView>
      <PrimaryButton label={paid ? t("일주일 채우기") : t("하루치 채우기")} onPress={go} loading={busy} />
      {!paid ? (
        <TextButton
          label={t("일주일 채우기(구독)")}
          onPress={() => {
            onClose();
            router.push({ pathname: "/paywall", params: { reason: "mealplan" } });
          }}
        />
      ) : null}
    </Sheet>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <Text variant="bodyBold">{title}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{children}</View>
    </View>
  );
}
function SwitchRow({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={[styles.rowBetween, { minHeight: size.touchMin }]}>
      <Text variant="body" style={{ flex: 1 }}>
        {label}
      </Text>
      <Switch value={value} onValueChange={onChange} accessibilityLabel={label} />
    </View>
  );
}

const styles = StyleSheet.create({
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  stepper: { flexDirection: "row", alignItems: "center", gap: 8 },
  note: { flexDirection: "row", gap: 8, borderWidth: 1, borderRadius: radius.small, padding: 10, alignItems: "center" },
});

import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { router } from "expo-router";
import type { MealSlot, RecipeDetail } from "@sotdam/shared";
import { t, tk } from "@sotdam/shared";
import { api, errorKind, errorMessage } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { PANTRY_ITEMS } from "@/lib/ingredients";
import { MEAL_SLOTS, mealSlotLabel } from "@/lib/labels";
import { requireLogin } from "@/lib/session";
import { PrimaryButton, SecondaryButton } from "@/ui/Button";
import { Chip } from "@/ui/Chip";
import { Sheet } from "@/ui/Sheet";
import { Text } from "@/ui/Text";
import { usePalette } from "@/ui/theme";

/** 재료 원형 썸네일 그림: 아는 재료는 그림문자, 아니면 첫 글자. */
export function ingredientGlyph(name: string): { emoji?: string; letter: string } {
  const hit = PANTRY_ITEMS.find((x) => name.includes(x.name));
  return { emoji: hit?.emoji, letter: Array.from(name.trim())[0] ?? "·" };
}

/** 분을 정보 타일용 숫자 + 단위로. */
export function splitMinutes(m: number): { value: string; unit: string } {
  if (m < 60) return { value: String(m), unit: t("분") };
  if (m < 60 * 24) {
    const h = Math.floor(m / 60);
    const r = m % 60;
    return r ? { value: `${h}:${String(r).padStart(2, "0")}`, unit: t("시간") } : { value: String(h), unit: t("시간") };
  }
  return { value: String(Math.round(m / (60 * 24))), unit: t("일") };
}

/** 지금부터 m분 뒤 완성 예정 시각: "오후 3:03", 날을 넘기면 "내일 오전 1:20", 하루 넘으면 "12월 9일". */
export function finishLabel(m: number, now = new Date()): string {
  const at = new Date(now.getTime() + m * 60_000);
  if (m >= 60 * 24) return t("{m}월 {d}일", { m: at.getMonth() + 1, d: at.getDate() });
  const h = at.getHours();
  const hm = { h: h % 12 === 0 ? 12 : h % 12, mm: String(at.getMinutes()).padStart(2, "0") };
  const time = h < 12 ? t("오전 {h}:{mm}", hm) : t("오후 {h}:{mm}", hm);
  return at.getDate() !== now.getDate() ? t("내일 {time}", { time }) : time;
}

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const DAYS = [
  { off: 0, label: tk("오늘") },
  { off: 1, label: tk("내일") },
  { off: 2, label: tk("모레") },
];

/** '식단에 넣기' 시트: 날(오늘·내일·모레) + 끼니 → /me/meal-plan/entries. */
export function MealAddSheet({ r, servings, visible, onClose }: { r: RecipeDetail; servings: number; visible: boolean; onClose: () => void }) {
  const p = usePalette();
  const hour = new Date().getHours();
  const [day, setDay] = useState(0);
  const [slot, setSlot] = useState<MealSlot>(hour < 10 ? "BREAKFAST" : hour < 15 ? "LUNCH" : "DINNER");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const add = async () => {
    if (!requireLogin(t("식단은 로그인하면 쓸 수 있어요."))) return;
    setBusy(true);
    setErr(null);
    try {
      const d = new Date();
      d.setDate(d.getDate() + day);
      await api.mealPlan.add({ date: ymd(d), slot, recipeId: r.id, servings });
      haptic.success();
      setDone(true);
    } catch (e) {
      if (errorKind(e) === "plan" || errorKind(e) === "limit") {
        onClose();
        router.push({ pathname: "/paywall", params: { reason: "mealplan" } });
        return;
      }
      setErr(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const close = () => {
    setDone(false);
    setErr(null);
    onClose();
  };

  return (
    <Sheet visible={visible} onClose={close}>
      <Text variant="title" accessibilityRole="header">
        {t("식단에 넣기")}
      </Text>
      {done ? (
        <>
          <Text variant="body">
            {t("{day} {slot}에 「{title}」을(를) 넣었어요.", { day: t(DAYS[day].label), slot: mealSlotLabel[slot], title: r.title })}
          </Text>
          <PrimaryButton
            label={t("식단 보기")}
            onPress={() => {
              close();
              router.push("/meal-plan");
            }}
          />
          <SecondaryButton label={t("닫기")} onPress={close} />
        </>
      ) : (
        <>
          <Text variant="bodyBold">{t("언제 먹을까요?")}</Text>
          <View style={styles.wrap}>
            {DAYS.map((d, i) => (
              <Chip key={d.off} label={t(d.label)} selected={day === i} onPress={() => setDay(i)} />
            ))}
          </View>
          <View style={styles.wrap}>
            {MEAL_SLOTS.map((s) => (
              <Chip key={s} label={mealSlotLabel[s]} selected={slot === s} onPress={() => setSlot(s)} />
            ))}
          </View>
          <Text variant="caption" color={p.muted}>
            {t("{n}인분으로 넣어요. 식단 화면에서 장보기 목록으로 한 번에 옮길 수 있어요.", { n: servings })}
          </Text>
          {err ? (
            <Text variant="body" accessibilityRole="alert">
              {err}
            </Text>
          ) : null}
          <PrimaryButton label={t("넣기")} onPress={add} loading={busy} />
        </>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({ wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 } });

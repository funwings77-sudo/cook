import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { t } from "@sotdam/shared";
import { AVOID_ITEMS } from "@/lib/ingredients";
import { setPrefs, type Prefs } from "@/lib/prefs";
import { PrimaryButton, TextButton } from "@/ui/Button";
import { Chip } from "@/ui/Chip";
import { Screen } from "@/ui/Screen";
import { Text } from "@/ui/Text";
import { glass, radius, usePalette } from "@/ui/theme";

/** 처음 실행: 가입 없이 질문 2개만. 로그인은 저장·기록할 때만 묻는다. */
export default function Onboarding() {
  const p = usePalette();
  const [step, setStep] = useState<0 | 1>(0);
  const [avoid, setAvoid] = useState<string[]>([]);
  const [unit, setUnit] = useState<Prefs["unit"]>("HOUSEHOLD");

  const toggle = (n: string) => setAvoid((a) => (a.includes(n) ? a.filter((x) => x !== n) : [...a, n]));
  const finish = () => {
    setPrefs({ onboarded: true, avoidIngredients: avoid, unit });
    router.replace("/");
  };

  return (
    <Screen
      topTitle={`${step + 1} / 2`}
      headline={step === 0 ? { soft: t("먼저 알려 주세요,"), strong: t("못 먹는 재료가 있나요?") } : { soft: t("하나만 더요,"), strong: t("재료 양은 어떻게 볼까요?") }}
      subtitle={step === 0 ? t("고르면 그 재료가 든 레시피는 알려 드려요. 없으면 건너뛰어요.") : t("나중에 '나'에서 바꿀 수 있어요.")}
      footer={
        step === 0 ? (
          <View style={styles.footerRow}>
            <TextButton label={t("건너뛰기")} onPress={() => setStep(1)} />
            <PrimaryButton label={t("다음")} onPress={() => setStep(1)} style={{ flex: 1 }} />
          </View>
        ) : (
          <PrimaryButton label={t("시작하기")} large onPress={finish} />
        )
      }
    >
      <Text variant="caption" color={p.muted}>
        {step + 1} / 2
      </Text>
      {step === 0 ? (
        <View style={styles.wrap}>
          {AVOID_ITEMS.map((it) => (
            <Chip key={it.name} label={t(it.name)} emoji={it.emoji} selected={avoid.includes(it.name)} onPress={() => toggle(it.name)} check />
          ))}
        </View>
      ) : (
        <View style={{ gap: 12 }}>
          {(
            [
              { v: "HOUSEHOLD", t: t("컵 · 숟가락"), d: t("집에 있는 컵과 숟가락으로 재요") },
              { v: "METRIC", t: t("그램"), d: t("저울로 정확하게 재요") },
            ] as const
          ).map((o) => {
            const on = unit === o.v;
            return (
              <View key={o.v}>
                <Chip label={o.t} selected={on} onPress={() => setUnit(o.v)} check />
                <Text variant="caption" color={p.muted} style={{ marginTop: 4, marginLeft: 8 }}>
                  {o.d}
                </Text>
              </View>
            );
          })}
          <View style={[styles.note, glass(p)]}>
            <Text variant="body" color={p.muted}>
              {t("가입하지 않아도 바로 쓸 수 있어요. 레시피를 저장하거나 기록할 때만 로그인을 물어봐요.")}
            </Text>
          </View>
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  footerRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  note: { borderRadius: radius.card, padding: 16, marginTop: 8 },
});

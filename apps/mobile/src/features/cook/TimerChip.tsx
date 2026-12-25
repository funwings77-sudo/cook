import { memo, useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Speech from "expo-speech";
import { color, intlLocale, t } from "@sotdam/shared";
import { haptic } from "@/lib/haptics";
import { Text } from "@/ui/Text";

export type RunningTimer = { key: string; label: string; endsAt: number; notifId: string | null };

const fmt = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
};

/**
 * 이름 붙은 타이머 하나. 남은 시간은 끝나는 시각(타임스탬프)에서 계산하고,
 * 1초마다 이 칩만 다시 그린다(요리 화면 전체는 다시 그리지 않음).
 */
export const TimerChip = memo(function TimerChip({ t: timer, onRemove }: { t: RunningTimer; onRemove: (key: string) => void }) {
  const [now, setNow] = useState(() => Date.now());
  const fired = useRef(false);
  const left = timer.endsAt - now;
  const done = left <= 0;

  useEffect(() => {
    if (done) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [done]);

  useEffect(() => {
    if (done && !fired.current) {
      fired.current = true;
      haptic.success();
      Speech.speak(t("{label} 끝났어요", { label: timer.label }), { language: intlLocale() });
    }
  }, [done, timer.label]);

  return (
    <View
      style={[styles.chip, { backgroundColor: done ? color.saffron : color.cookCard }]}
      accessibilityLiveRegion={done ? "assertive" : "none"}
      accessibilityLabel={done ? t("{label} 끝났어요", { label: timer.label }) : t("{label} {time} 남음", { label: timer.label, time: fmt(left) })}
    >
      <Ionicons name={done ? "alarm" : "timer-outline"} size={18} color={done ? color.ink : color.cookText} />
      <Text variant="bodyBold" color={done ? color.ink : color.cookText} numberOfLines={1} style={{ flexShrink: 1 }}>
        {timer.label}
      </Text>
      <Text variant="bodyBold" color={done ? color.ink : color.cookText} style={{ fontVariant: ["tabular-nums"] }}>
        {done ? t("끝!") : fmt(left)}
      </Text>
      <Pressable onPress={() => onRemove(timer.key)} accessibilityRole="button" accessibilityLabel={t("{label} 타이머 끄기", { label: timer.label })} hitSlop={10} style={styles.x}>
        <Ionicons name="close" size={18} color={done ? color.ink : color.cookMuted} />
      </Pressable>
    </View>
  );
});

const styles = StyleSheet.create({
  chip: { flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 24, paddingLeft: 14, minHeight: 48 },
  x: { width: 40, height: 48, alignItems: "center", justifyContent: "center" },
});

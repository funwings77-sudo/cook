import { memo, useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Ionicons } from "@/ui/Icon";
import * as Speech from "expo-speech";
import { color, intlLocale, t } from "@sotdam/shared";
import { haptic } from "@/lib/haptics";
import { Text } from "@/ui/Text";
import { fonts } from "@/ui/theme";

export type RunningTimer = { key: string; label: string; endsAt: number; /** 전체 초(고리 그림) */ total?: number; notifId: string | null };

export const timerClock = (ms: number) => {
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
      style={[styles.chip, done && { backgroundColor: "#fff5d9", borderColor: color.saffron }]}
      accessibilityLiveRegion={done ? "assertive" : "none"}
      accessibilityLabel={done ? t("{label} 끝났어요", { label: timer.label }) : t("{label} {time} 남음", { label: timer.label, time: timerClock(left) })}
    >
      <TimerRing left={timer.total ? left / 1000 / timer.total : done ? 0 : 1} size={44} />
      <View style={{ flex: 1 }}>
        <Text variant="caption" color={color.cookMuted} numberOfLines={1}>{timer.label}</Text>
        <Text style={[timerText, { fontSize: 25, lineHeight: 31 }]}>{done ? t("끝!") : timerClock(left)}</Text>
      </View>
      <Pressable onPress={() => onRemove(timer.key)} accessibilityRole="button" accessibilityLabel={t("{label} 타이머 끄기", { label: timer.label })} hitSlop={10} style={styles.x}>
        <Ionicons name="close" size={18} color={color.cookMuted} />
      </Pressable>
    </View>
  );
});

/** 타이머 고리: 남은 만큼 노랑. 반쪽 두 개를 돌려 그린다(앱에는 벡터 그림 도구가 없다) */
export function TimerRing({ left, size = 64 }: { left: number; size?: number }) {
  const deg = Math.max(0, Math.min(1, left)) * 360, w = size >= 60 ? 7 : 5, half = size / 2;
  const ring = { width: size, height: size, borderRadius: half, borderWidth: w } as const;
  const side = (right: boolean) => (
    <View style={{ position: "absolute", top: 0, [right ? "right" : "left"]: 0, width: half, height: size, overflow: "hidden" }}>
      <View style={[ring, { position: "absolute", [right ? "right" : "left"]: 0, borderColor: "transparent", [right ? "borderLeftColor" : "borderRightColor"]: color.saffron, [right ? "borderBottomColor" : "borderTopColor"]: color.saffron,
        transform: [{ rotate: `${45 + (right ? Math.min(deg, 180) : Math.max(deg - 180, 0))}deg` }] }]} />
    </View>
  );
  return (
    <View style={{ width: size, height: size }} accessible={false}>
      <View style={[ring, { borderColor: color.cookLine }]} />
      {deg >= 359.9 ? <View style={[ring, { position: "absolute", borderColor: color.saffron }]} /> : <>{side(true)}{side(false)}</>}
    </View>
  );
}

export const timerText = { fontFamily: fonts.semibold, fontSize: 33, lineHeight: 39, letterSpacing: -1.2, fontVariant: ["tabular-nums"] } as const;

const styles = StyleSheet.create({
  chip: { flexDirection: "row", alignItems: "center", gap: 12, borderWidth: 1, borderColor: color.cookLine, borderRadius: 22, paddingLeft: 14, paddingVertical: 8 },
  x: { width: 44, height: 48, alignItems: "center", justifyContent: "center" },
});

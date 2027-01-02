import { Pressable, StyleSheet, View } from "react-native";

/** 켜고 끄기(DESIGN §28, 웹과 같다): 50×30, 켜면 노랑 · 끄면 회색, 흰 손잡이 24. React Native Switch 와 같은 이름의 값을 받는다 */
export function Switch({ value, onValueChange, disabled, accessibilityLabel }: { value?: boolean; onValueChange?: (v: boolean) => void; disabled?: boolean; accessibilityLabel?: string }) {
  return (
    <Pressable
      onPress={() => onValueChange?.(!value)}
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityState={{ checked: !!value, disabled: !!disabled }}
      accessibilityLabel={accessibilityLabel}
      hitSlop={10}
      style={[styles.track, { backgroundColor: value ? "#f7be2b" : "#d6d3cc", opacity: disabled ? 0.5 : 1 }]}
    >
      <View style={[styles.knob, { left: value ? 23 : 3 }]} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  track: { width: 50, height: 30, borderRadius: 15 },
  knob: { position: "absolute", top: 3, width: 24, height: 24, borderRadius: 12, backgroundColor: "#ffffff" },
});

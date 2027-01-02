import { forwardRef, type ComponentRef } from "react";
import { StyleSheet, TextInput, View, type TextInputProps } from "react-native";
import { Text } from "./Text";
import { fonts, r5, usePalette } from "./theme";

/** 이름표가 붙은 입력칸(높이 56, 여러 줄 가능). 이름표는 화면 읽기에도 그대로 쓴다. */
export const Field = forwardRef<ComponentRef<typeof TextInput>, TextInputProps & { label?: string; hint?: string }>(function Field({ label, hint, style, multiline, ...rest }, ref) {
  const p = usePalette();
  return (
    <View style={{ gap: 6 }}>
      {label ? (
        <Text variant="caption" style={{ fontFamily: fonts.semibold }}>
          {label}
        </Text>
      ) : null}
      <TextInput
        ref={ref}
        placeholderTextColor={p.muted}
        accessibilityLabel={label ?? rest.placeholder}
        multiline={multiline}
        textAlignVertical={multiline ? "top" : "center"}
        {...rest}
        style={[styles.input, { borderColor: p.glassLine, color: p.text, backgroundColor: p.bg }, multiline && styles.multi, style]}
      />
      {hint ? (
        <Text variant="caption" color={p.muted}>
          {hint}
        </Text>
      ) : null}
    </View>
  );
});

/** 숫자 입력칸: 빈칸은 undefined. */
export function NumField({ label, value, onChange, hint, placeholder, decimal = true }: { label: string; value: string; onChange: (v: string) => void; hint?: string; placeholder?: string; decimal?: boolean }) {
  return (
    <Field
      label={label}
      hint={hint}
      value={value}
      placeholder={placeholder}
      onChangeText={(t) => onChange(t.replace(decimal ? /[^0-9.]/g : /[^0-9]/g, ""))}
      keyboardType={decimal ? "decimal-pad" : "number-pad"}
      returnKeyType="done"
    />
  );
}
export const num = (v: string): number | undefined => {
  const n = Number(v);
  return v.trim() === "" || !Number.isFinite(n) ? undefined : n;
};

const styles = StyleSheet.create({
  input: { minHeight: 54, borderWidth: 1, borderRadius: 16, paddingHorizontal: 16, fontSize: 16, fontFamily: fonts.medium, letterSpacing: -0.3 },
  multi: { minHeight: 120, paddingTop: 14, paddingBottom: 14, borderRadius: r5.small },
});

import { useState } from "react";
import { Pressable, StyleSheet, TextInput, View, type TextInputProps } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { t } from "@sotdam/shared";
import { usePalette } from "./theme";

/** 비밀번호 칸 + 오른쪽 눈 아이콘(보기 · 숨기기). 웹 components/PasswordInput 과 같다. */
export function PasswordInput({ style, ...props }: Omit<TextInputProps, "secureTextEntry">) {
  const p = usePalette();
  const [show, setShow] = useState(false);
  return (
    <View>
      <TextInput {...props} secureTextEntry={!show} autoCapitalize="none" autoCorrect={false} spellCheck={false} style={[style, { paddingRight: 56 }]} />
      <Pressable
        onPress={() => setShow((v) => !v)}
        accessibilityRole="button"
        accessibilityLabel={show ? t("비밀번호 숨기기") : t("비밀번호 보기")}
        style={styles.eye}
      >
        <Ionicons name={show ? "eye-outline" : "eye-off-outline"} size={22} color={p.muted} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  eye: { position: "absolute", right: 4, top: 0, bottom: 0, width: 48, alignItems: "center", justifyContent: "center" },
});

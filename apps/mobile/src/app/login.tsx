import { useState } from "react";
import { KeyboardAvoidingView, Platform, StyleSheet, TextInput, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { t } from "@sotdam/shared";
import { errorMessage } from "@/lib/api";
import { login, signup } from "@/lib/session";
import { PrimaryButton, TextButton } from "@/ui/Button";
import { Screen } from "@/ui/Screen";
import { Text } from "@/ui/Text";
import { fonts, glass, radius, size, usePalette } from "@/ui/theme";

/** 로그인은 저장·기록할 때만 나타나는 모달. */
export default function Login() {
  const p = usePalette();
  const { reason } = useLocalSearchParams<{ reason?: string }>();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const valid = /\S+@\S+\.\S+/.test(email) && password.length >= 8 && (mode === "login" || name.trim().length > 0);
  const submit = async () => {
    setBusy(true);
    setErr(null);
    try {
      if (mode === "login") await login(email.trim(), password);
      else await signup(email.trim(), password, name.trim());
      router.back();
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const input = [styles.input, glass(p), { color: p.text }];
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Screen
        back
        title={mode === "login" ? t("로그인") : t("가입하기")}
        headline={mode === "login" ? { soft: t("다시 만나서"), strong: t("반가워요") } : { soft: t("솥담과 함께"), strong: t("요리를 시작해요") }}
        subtitle={reason ?? t("저장하고 기록하려면 로그인이 필요해요.")}
        footer={<PrimaryButton label={mode === "login" ? t("로그인") : t("가입하고 시작")} onPress={submit} disabled={!valid} loading={busy} />}
      >
        <View style={{ gap: 12 }}>
          {mode === "signup" ? (
            <TextInput style={input} placeholder={t("이름(별명)")} placeholderTextColor={p.muted} value={name} onChangeText={setName} accessibilityLabel={t("이름")} />
          ) : null}
          <TextInput
            style={input}
            placeholder={t("이메일")}
            placeholderTextColor={p.muted}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            textContentType="emailAddress"
            value={email}
            onChangeText={setEmail}
            accessibilityLabel={t("이메일")}
          />
          <TextInput
            style={input}
            placeholder={t("비밀번호(8자 이상)")}
            placeholderTextColor={p.muted}
            secureTextEntry
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            textContentType={mode === "login" ? "password" : "newPassword"}
            value={password}
            onChangeText={setPassword}
            accessibilityLabel={t("비밀번호")}
          />
          {err ? (
            <Text variant="body" color={p.muted} accessibilityRole="alert">
              {err}
            </Text>
          ) : null}
          <TextButton label={mode === "login" ? t("처음이에요 — 가입하기") : t("이미 계정이 있어요 — 로그인")} onPress={() => setMode(mode === "login" ? "signup" : "login")} />
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  input: { minHeight: size.buttonH, borderRadius: radius.small, paddingHorizontal: 16, fontSize: 16, fontFamily: fonts.regular },
});

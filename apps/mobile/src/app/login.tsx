import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Linking, StyleSheet, TextInput, View } from "react-native";
import { Switch } from "@/ui/Switch";
import { router, useLocalSearchParams } from "expo-router";
import { t } from "@sotdam/shared";
import { api, errorMessage } from "@/lib/api";
import { WEB_URL } from "@/lib/config";
import { login, loginClosed, loginWithSns, signup } from "@/lib/session";
import { PrimaryButton, SecondaryButton, TextButton } from "@/ui/Button";
import { PasswordInput } from "@/ui/PasswordInput";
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
  // 만 14세 이상 확인(가입할 때만). SNS 로 처음 가입하는 계정도 이 확인이 있어야 서버가 계정을 만든다.
  const [over14, setOver14] = useState(false);
  const [ageAsk, setAgeAsk] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  // SNS 간편 로그인: 서버에 키가 있는 서비스만
  const [sns, setSns] = useState<string[]>([]);
  const [snsBusy, setSnsBusy] = useState<string | null>(null);
  useEffect(() => {
    api.auth.oauthProviders().then(setSns).catch(() => setSns([]));
  }, []);
  useEffect(() => loginClosed, []);
  const snsLogin = async (provider: string) => {
    setSnsBusy(provider);
    setErr(null);
    try {
      const r = await loginWithSns(provider, over14);
      if (r === "ok") router.back();
      else if (r === "age") {
        // 처음 가입하는 SNS 계정: 가입 화면으로 바꾸고 확인을 받은 뒤 같은 서비스로 다시
        setMode("signup");
        setAgeAsk(provider);
        setErr(t("처음 가입하시네요. 만 14세 이상인지 확인한 뒤 다시 눌러 주세요."));
      }
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setSnsBusy(null);
    }
  };

  const valid = /\S+@\S+\.\S+/.test(email) && password.length >= 8 && (mode === "login" || (name.trim().length > 0 && over14));
  const submit = async () => {
    setBusy(true);
    setErr(null);
    try {
      if (mode === "login") await login(email.trim(), password);
      else await signup(email.trim(), password, name.trim(), over14);
      router.back();
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const input = [styles.input, glass(p), { color: p.text }];
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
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
          <PasswordInput
            style={input}
            placeholder={t("비밀번호(8자 이상)")}
            placeholderTextColor={p.muted}
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            textContentType={mode === "login" ? "password" : "newPassword"}
            value={password}
            onChangeText={setPassword}
            returnKeyType="go"
            onSubmitEditing={() => valid && !busy && void submit()}
            accessibilityLabel={t("비밀번호")}
          />
          {mode === "signup" ? (
            <View style={[styles.age, glass(p)]}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="bodyBold">{t("만 14세 이상이에요")}</Text>
                <Text variant="caption" color={p.muted}>
                  {t("가입하면 이용약관과 개인정보처리방침에 동의하는 것으로 봐요.")}
                </Text>
                {WEB_URL ? (
                  <View style={{ flexDirection: "row", gap: 16 }}>
                    <Text variant="caption" color={p.text} style={styles.link} accessibilityRole="link" onPress={() => void Linking.openURL(`${WEB_URL}/terms`).catch(() => undefined)}>
                      {t("이용약관")}
                    </Text>
                    <Text variant="caption" color={p.text} style={styles.link} accessibilityRole="link" onPress={() => void Linking.openURL(`${WEB_URL}/privacy`).catch(() => undefined)}>
                      {t("개인정보처리방침")}
                    </Text>
                  </View>
                ) : null}
              </View>
              <Switch
                value={over14}
                onValueChange={(v) => {
                  setOver14(v);
                  if (v && ageAsk) setErr(null);
                }}
                accessibilityLabel={t("만 14세 이상이에요")}
              />
            </View>
          ) : null}
          {err ? (
            <Text variant="body" color={p.muted} accessibilityRole="alert">
              {err}
            </Text>
          ) : null}
          {sns.filter((k) => SNS_NAMES[k]).length > 0 ? (
            <View style={{ gap: 10, marginTop: 8 }} accessibilityLabel={t("간편 로그인")}>
              <Text variant="caption" color={p.muted} style={{ textAlign: "center" }}>
                {t("간편 로그인")}
              </Text>
              {sns.filter((k) => SNS_NAMES[k]).map((k) => (
                <SecondaryButton
                  key={k}
                  label={snsBusy === k ? t("이동하는 중…") : SNS_NAMES[k]()}
                  onPress={() => void snsLogin(k)}
                  disabled={snsBusy !== null}
                />
              ))}
            </View>
          ) : null}
          <TextButton label={mode === "login" ? t("처음이에요 — 가입하기") : t("이미 계정이 있어요 — 로그인")} onPress={() => setMode(mode === "login" ? "signup" : "login")} />
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}

/** 서비스 버튼 글자(상표 로고는 쓰지 않는다). */
const SNS_NAMES: Record<string, () => string> = {
  kakao: () => t("카카오로 계속하기"),
  naver: () => t("네이버로 계속하기"),
  google: () => t("Google로 계속하기"),
  line: () => t("LINE으로 계속하기"),
};

const styles = StyleSheet.create({
  link: { textDecorationLine: "underline", paddingVertical: 6 },
  age: { flexDirection: "row", alignItems: "center", gap: 12, borderWidth: 1, borderRadius: radius.small, padding: 14, minHeight: size.buttonH },
  input: { minHeight: size.buttonH, borderRadius: radius.small, paddingHorizontal: 16, fontSize: 16, fontFamily: fonts.regular },
});

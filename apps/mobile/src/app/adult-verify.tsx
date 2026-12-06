import { useState } from "react";
import { KeyboardAvoidingView, Platform, StyleSheet, TextInput, View } from "react-native";
import { router } from "expo-router";
import { api, errorMessage } from "@/lib/api";
import { setUser } from "@/lib/session";
import { PrimaryButton } from "@/ui/Button";
import { Screen } from "@/ui/Screen";
import { Text } from "@/ui/Text";
import { fonts, glass, radius, size, usePalette } from "@/ui/theme";
import { t } from "@sotdam/shared";

/** 성인 확인(만 19세 이상). 운영에서는 휴대폰 본인확인으로 바뀐다. */
export default function AdultVerify() {
  const p = usePalette();
  const [name, setName] = useState("");
  const [birth, setBirth] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const digits = birth.replace(/\D/g, "");
  const iso = digits.length === 8 ? `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6, 8)}` : "";
  const valid = name.trim().length > 0 && !!iso && !Number.isNaN(Date.parse(iso));

  const submit = async () => {
    setBusy(true);
    setErr(null);
    try {
      const u = await api.auth.verifyAdult({ name: name.trim(), birthDate: iso });
      setUser(u);
      if (!u.adultVerified) setErr(t("만 19세 이상만 확인할 수 있어요."));
      else router.back();
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const input = [styles.input, glass(p), { color: p.text }];
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Screen back title={t("성인 확인")} headline={{ soft: t("술 레시피를 보기 전에"), strong: t("나이를 확인해요") }} subtitle={t("술 빚기·담금주 레시피와 양조장 체험은 만 19세 이상만 볼 수 있어요.")} footer={<PrimaryButton label={t("확인하기")} onPress={submit} disabled={!valid} loading={busy} />}>
        <View style={{ gap: 12 }}>
          <TextInput style={input} placeholder={t("이름")} placeholderTextColor={p.muted} value={name} onChangeText={setName} accessibilityLabel={t("이름")} textContentType="name" />
          <TextInput
            style={input}
            placeholder={t("생년월일 8자리 (예: 19900101)")}
            placeholderTextColor={p.muted}
            keyboardType="number-pad"
            maxLength={10}
            value={birth}
            onChangeText={setBirth}
            accessibilityLabel={t("생년월일 8자리")}
          />
          {err ? (
            <Text variant="body" color={p.muted} accessibilityRole="alert">
              {err}
            </Text>
          ) : null}
          <Text variant="caption" color={p.muted}>
            {t("입력한 정보는 나이 확인에만 써요.")}
          </Text>
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  input: { minHeight: size.buttonH, borderRadius: radius.small, paddingHorizontal: 16, fontSize: 16, fontFamily: fonts.regular },
});

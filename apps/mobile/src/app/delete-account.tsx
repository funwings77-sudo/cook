import { useState } from "react";
import { KeyboardAvoidingView, Platform, StyleSheet, TextInput, View } from "react-native";
import { router } from "expo-router";
import { getLocale, t } from "@sotdam/shared";
import { api, errorMessage } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { logout } from "@/lib/session";
import { useAsync } from "@/lib/useAsync";
import { PrimaryButton, SecondaryButton } from "@/ui/Button";
import { Screen } from "@/ui/Screen";
import { ErrorState, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { fonts, glass, radius, size, usePalette } from "@/ui/theme";

/**
 * 회원 탈퇴(앱 스토어 심사: 앱 안에서 계정을 지울 수 있어야 한다).
 * 서버(POST /me/deletion)가 개인 데이터를 지우고 공개 글은 '탈퇴한 회원'으로 바꾸며, 남은 로그인 토큰도 바로 막는다.
 */
export default function DeleteAccount() {
  const p = usePalette();
  const info = useAsync(() => api.auth.deletionInfo(), []);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  // 한국어 화면은 '탈퇴', 다른 언어 화면은 'DELETE'(서버가 둘 다 받는다)
  const word = getLocale() === "ko" ? (info.data?.confirmText ?? "탈퇴") : "DELETE";
  const needsPassword = !!info.data?.needsPassword;
  const ready = !!info.data && confirm.trim().toLowerCase() === word.toLowerCase() && (!needsPassword || password.length > 0);

  const submit = async () => {
    if (!info.data) return;
    setBusy(true);
    setErr(null);
    try {
      await api.auth.deleteAccount({ confirm: confirm.trim(), ...(needsPassword ? { password } : {}) });
      haptic.success();
      // 서버에서 계정이 지워졌으니 이 기기의 로그인 · 구매 연결도 정리한다(푸시 해제 실패는 무시됨)
      await logout();
      if (router.canDismiss()) router.dismissAll();
      router.replace("/");
    } catch (e) {
      setErr(errorMessage(e));
      setBusy(false);
    }
  };

  const input = [styles.input, glass(p), { color: p.text }];
  const points = [
    t("이메일·닉네임·생년월일과 냉장고·장보기·저장한 레시피·내 레시피·알림은 바로 지워져요."),
    t("공개한 레시피·글·후기는 남고, 작성자가 '탈퇴한 회원'으로 바뀌어요. 먼저 지우고 싶으면 탈퇴 전에 지워 주세요."),
    t("결제·주문 기록은 법에 따라 5년 동안 보관한 뒤 지워요."),
    t("웹 정기 결제는 다음 결제부터 멈춰요. 앱 스토어 구독은 스토어에서 직접 해지해 주세요."),
  ];
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Screen
        back
        title={t("회원 탈퇴")}
        footer={
          <View style={styles.row}>
            <SecondaryButton label={t("그만두기")} onPress={() => router.back()} disabled={busy} style={{ flex: 1 }} />
            <View style={{ flex: 1 }}>
              <PrimaryButton label={busy ? t("탈퇴하는 중…") : t("탈퇴하기")} onPress={submit} disabled={!ready} loading={busy} />
            </View>
          </View>
        }
      >
        <View style={{ gap: 16 }}>
          <View style={[styles.card, glass(p)]}>
            <Text variant="bodyBold" color={p.tomato}>
              {t("탈퇴하면 되돌릴 수 없어요.")}
            </Text>
            {points.map((s) => (
              <View key={s} style={styles.point}>
                <Text variant="body" color={p.muted}>
                  ·
                </Text>
                <Text variant="body" style={{ flex: 1 }}>
                  {s}
                </Text>
              </View>
            ))}
          </View>

          {info.loading ? (
            <Skeleton height={size.buttonH} />
          ) : info.error ? (
            <ErrorState error={info.error} onRetry={info.reload} compact />
          ) : (
            <View style={{ gap: 12 }}>
              {needsPassword ? (
                <TextInput
                  style={input}
                  placeholder={t("비밀번호")}
                  placeholderTextColor={p.muted}
                  secureTextEntry
                  autoCapitalize="none"
                  textContentType="password"
                  autoComplete="current-password"
                  value={password}
                  onChangeText={setPassword}
                  accessibilityLabel={t("비밀번호")}
                />
              ) : null}
              <Text variant="caption" color={p.muted}>
                {t("확인을 위해 '{word}'라고 적어 주세요", { word })}
              </Text>
              <TextInput
                style={input}
                placeholder={word}
                placeholderTextColor={p.muted}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="off"
                value={confirm}
                onChangeText={setConfirm}
                accessibilityLabel={t("확인을 위해 '{word}'라고 적어 주세요", { word })}
              />
            </View>
          )}

          {err ? (
            <Text variant="body" color={p.tomato} accessibilityRole="alert">
              {err}
            </Text>
          ) : null}
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.card, padding: 16, gap: 8, borderWidth: 1 },
  point: { flexDirection: "row", gap: 8 },
  row: { flexDirection: "row", gap: 8, alignItems: "center" },
  input: { minHeight: size.buttonH, borderRadius: radius.small, paddingHorizontal: 16, fontSize: 16, fontFamily: fonts.regular },
});

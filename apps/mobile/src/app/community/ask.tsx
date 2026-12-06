import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Switch, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Image } from "expo-image";
import { t } from "@sotdam/shared";
import type { Board } from "@sotdam/shared";
import { api, errorKind, errorMessage } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { BOARDS, boardLabel } from "@/lib/labels";
import { pickMedia } from "@/lib/media";
import { useIsPaid } from "@/lib/session";
import { uploadImage } from "@/lib/upload";
import { IconButton, PrimaryButton, SecondaryButton } from "@/ui/Button";
import { Chip } from "@/ui/Chip";
import { Field } from "@/ui/Field";
import { Screen } from "@/ui/Screen";
import { Text } from "@/ui/Text";
import { glass, radius, size, usePalette } from "@/ui/theme";

/** 질문하기: 게시판 · 제목 · 내용 · 사진(4장까지) · 전문가 상담(구독, FREE는 402 → 페이월). */
export default function Ask() {
  const p = usePalette();
  const paid = useIsPaid();
  const params = useLocalSearchParams<{ recipeId?: string; board?: Board }>();
  const [board, setBoard] = useState<Board>(params.board ?? "COOKING");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [expert, setExpert] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const add = async (camera: boolean) => {
    const m = await pickMedia({ camera });
    if (m) setPhotos((l) => [...l, m.uri].slice(0, 4));
  };
  const submit = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const ids: string[] = [];
      for (const u of photos) ids.push((await uploadImage(u, "COMMUNITY")).id);
      const th = await api.community.ask({
        board,
        title: title.trim(),
        body: body.trim(),
        recipeId: params.recipeId ? Number(params.recipeId) : undefined,
        photoUploadIds: ids.length ? ids : undefined,
        expertRequested: expert || undefined,
      });
      haptic.success();
      router.replace({ pathname: "/community/[id]", params: { id: String(th.id) } });
    } catch (e) {
      const k = errorKind(e);
      if (k === "plan") router.push({ pathname: "/paywall", params: { reason: "expert" } });
      else if (k === "limit") setMsg(t("이번 달 전문가 상담을 다 썼어요. 일반 질문으로는 계속 물어볼 수 있어요."));
      else setMsg(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const valid = title.trim().length >= 2 && body.trim().length >= 5;
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Screen back title={t("질문하기")} headline={{ soft: t("궁금한 것을"), strong: t("물어보세요") }} footer={<PrimaryButton label={expert ? t("전문가에게 묻기") : t("올리기")} onPress={submit} disabled={!valid} loading={busy} />}>
        <View style={styles.wrap}>
          {BOARDS.map((b) => (
            <Chip key={b} label={boardLabel[b]} selected={board === b} onPress={() => setBoard(b)} />
          ))}
        </View>
        <Field label={t("제목")} value={title} onChangeText={setTitle} placeholder={t("예: 소금빵 바닥이 자꾸 타요")} maxLength={80} />
        <Field label={t("내용")} value={body} onChangeText={setBody} placeholder={t("언제, 어떻게 했는지 자세히 쓰면 답이 빨라요")} multiline maxLength={3000} style={{ minHeight: 160 }} />
        {photos.length ? (
          <ScrollView horizontal contentContainerStyle={{ gap: 8 }} showsHorizontalScrollIndicator={false}>
            {photos.map((u, i) => (
              <View key={u}>
                <Image source={{ uri: u }} style={styles.photo} contentFit="cover" accessibilityLabel={t("사진 {n}", { n: i + 1 })} />
                <View style={{ position: "absolute", top: 4, right: 4 }}>
                  <IconButton icon="close" label={t("사진 {n} 빼기", { n: i + 1 })} onPress={() => setPhotos((l) => l.filter((x) => x !== u))} bg="rgba(0,0,0,0.5)" fg="#fff" />
                </View>
              </View>
            ))}
          </ScrollView>
        ) : null}
        {photos.length < 4 ? (
          <View style={{ flexDirection: "row", gap: 8 }}>
            <SecondaryButton label={t("사진 찍기")} icon="camera-outline" onPress={() => add(true)} style={{ flex: 1 }} />
            <SecondaryButton label={t("사진첩")} icon="images-outline" onPress={() => add(false)} style={{ flex: 1 }} />
          </View>
        ) : null}
        <View style={[styles.expert, glass(p)]}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="bodyBold">{t("전문가에게 묻기")}</Text>
            <Text variant="caption" color={p.muted}>
              {paid ? t("검수 크리에이터가 48시간 안에 답해요. 한 달에 쓸 수 있는 횟수가 있어요.") : t("구독 회원만 쓸 수 있어요. 켜고 올리면 구독 안내가 나와요.")}
            </Text>
          </View>
          <Switch value={expert} onValueChange={setExpert} accessibilityLabel={t("전문가에게 묻기")} />
        </View>
        {msg ? (
          <Text variant="body" color={p.muted} accessibilityRole="alert">
            {msg}
          </Text>
        ) : null}
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  photo: { width: 110, height: 110, borderRadius: radius.small },
  expert: { flexDirection: "row", alignItems: "center", gap: 12, borderWidth: 1, borderRadius: radius.card, padding: 14, minHeight: size.buttonH },
});
